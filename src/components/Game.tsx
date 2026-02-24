import React, { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { View, StyleSheet, Text, Dimensions, TouchableOpacity } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming,
    useAnimatedReaction,
    runOnJS,
    withDelay,
    cancelAnimation,
    SharedValue,
    Easing,
} from 'react-native-reanimated';
import { Player } from './Player';
import { Lane } from './Lane';
import { gridToScreen } from '../utils/projection';
import { useGameStore } from '../store/gameStore';
import { TILE_SIZE, ISO_SCALE_Y, GRID_WIDTH } from '../constants/game';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const ScoreDisplay = React.memo(() => {
    const score = useGameStore((state) => state.score);
    return <Text style={styles.score}>{score}</Text>;
});

export const Game = () => {
    const {
        movePlayer,
        mapLanes,
        status,
        resetGame,
        setGameOver,
        tick,
        handleTap,
        startGame,
    } = useGameStore(useShallow((state) => ({
        movePlayer: state.movePlayer,
        mapLanes: state.mapLanes,
        status: state.status,
        resetGame: state.resetGame,
        setGameOver: state.setGameOver,
        tick: state.tick,
        handleTap: state.handleTap,
        startGame: state.startGame,
    })));

    const scrollValue = useSharedValue(useGameStore.getState().cameraScrollY);

    // Sync scrollValue with store without re-rendering component.
    // posX/posY are deliberately NOT synced here during gameplay — the gesture
    // handler does the optimistic UI-thread update avoiding a JS round-trip stutter.
    useEffect(() => {
        const unsubscribe = useGameStore.subscribe(
            (state) => {
                scrollValue.value = state.cameraScrollY;
            }
        );
        return unsubscribe;
    }, []);

    // 2. Dimensions & Shared Values
    const { width: SCREEN_WIDTH, height: COMP_SCREEN_HEIGHT } = Dimensions.get('window');

    const cameraX = useSharedValue(0);
    const cameraY = useSharedValue(0);
    const posX = useSharedValue(useGameStore.getState().playerPos.x);
    const posY = useSharedValue(useGameStore.getState().playerPos.y);
    const playerOffsetX = useSharedValue(0);
    const sharedRidingId = useSharedValue<string | null>(null);
    const safeGracePeriod = useSharedValue(0);
    const playerJumping = useSharedValue(0);

    // useRef preserved here so hook CALL ORDER is stable across renders.
    // Holds the last confirmed spawn position for reference.
    const spawnPosRef = useRef(useGameStore.getState().playerPos);

    // On status change (start / restart): snap ALL position shared values back to
    // the store's safe spawn position. The move-time subscriber deliberately does
    // NOT sync posX/posY (that caused 1-2 frame jank); status changes are
    // infrequent so this is safe.
    useEffect(() => {
        const { playerPos } = useGameStore.getState();
        spawnPosRef.current = playerPos;
        posX.value = playerPos.x;
        posY.value = playerPos.y;
        playerOffsetX.value = 0;
        sharedRidingId.value = null;
        safeGracePeriod.value = 0;
        playerJumping.value = 0;
    }, [status]);

    // 3. Continuous Drowning & Screen-Off Check
    useAnimatedReaction(
        () => ({
            py: posY.value,
            rid: sharedRidingId.value, // Use UI-thread state
            st: status as string,
            safe: safeGracePeriod.value,
            px: posX.value,
            ox: playerOffsetX.value
        }),
        (cur) => {
            if (cur.st === 'PLAYING' && cur.safe === 0) {
                // visual X position
                const totalX = (cur.px * TILE_SIZE) + cur.ox;
                const isOffScreenX = totalX < -TILE_SIZE || totalX > SCREEN_WIDTH;

                const lane = mapLanes.find(l => l.index === cur.py);

                // If in river and not riding -> Drown
                // If riding but off screen -> Die
                if (lane && lane.type === 'river') {
                    if (cur.rid === null || isOffScreenX) {
                        runOnJS(setGameOver)('water');
                    }
                } else if (isOffScreenX && cur.rid !== null) {
                    // Even on non-river lanes, if riding, check if off-screen? 
                    // (Actually logs/cars only in specific lanes, but safe to check)
                    runOnJS(setGameOver)('screen');
                }
            }
        },
        [mapLanes, setGameOver]
    );

    // 4. Camera management (snappy — follows player immediately)
    useAnimatedReaction(
        () => ({
            gx: posX.value,
            gy: posY.value,
            ox: playerOffsetX.value,
        }),
        (cur) => {
            const screenPos = gridToScreen(cur.gx, cur.gy);
            const totalX = screenPos.x + cur.ox;
            // Tighter spring: player pop feels instant, no visible lag
            cameraX.value = withSpring(totalX, { damping: 25, stiffness: 350, mass: 0.6 });
            cameraY.value = withSpring(screenPos.y, { damping: 25, stiffness: 350, mass: 0.6 });
        },
        [posX, posY, playerOffsetX]
    );

    // 5. Game Clock / Tick
    useEffect(() => {
        if (status !== 'PLAYING') return;

        const interval = setInterval(() => {
            tick();
        }, 50); // 20fps is plenty for camera scroll — reduces JS thread load

        return () => clearInterval(interval);
    }, [status, tick]);

    const worldStyle = useAnimatedStyle(() => {
        // Convert grid scroll to screen coordinates
        const scrollPos = gridToScreen(0, scrollValue.value);

        return {
            transform: [
                { translateX: cameraX.value * -1 + SCREEN_WIDTH / 2 - (TILE_SIZE / 2) },
                { translateY: (cameraY.value - scrollPos.y) * -1 + COMP_SCREEN_HEIGHT * 0.7 }
            ]
        };
    }, [SCREEN_WIDTH, COMP_SCREEN_HEIGHT]);

    // Gestures
    const isGestureProcessing = useSharedValue(false);

    const pan = Gesture.Pan()
        .onStart(() => {
            isGestureProcessing.value = false;
        })
        .onUpdate((e) => {
            'worklet';
            if (isGestureProcessing.value) return;
            const { translationX, translationY } = e;
            const threshold = 15;

            if (Math.abs(translationX) > threshold || Math.abs(translationY) > threshold) {
                isGestureProcessing.value = true;
                if (Math.abs(translationX) > Math.abs(translationY)) {
                    const dir = translationX > 0 ? 'RIGHT' : 'LEFT';
                    // Instant optimistic move on UI thread
                    if (dir === 'LEFT' && posX.value > 0) {
                        posX.value -= 1;
                        playerOffsetX.value += TILE_SIZE;
                    }
                    if (dir === 'RIGHT' && posX.value < GRID_WIDTH - 1) {
                        posX.value += 1;
                        playerOffsetX.value -= TILE_SIZE;
                    }

                    playerJumping.value = 1;
                    playerJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                    // Auto-reset the gate after hop duration so next swipe registers
                    isGestureProcessing.value = withDelay(130, withTiming(0, { duration: 0 })) as unknown as boolean;

                    runOnJS(movePlayer)(dir);
                } else {
                    const dir = translationY > 0 ? 'DOWN' : 'UP';
                    if (dir === 'UP') posY.value += 1;
                    if (dir === 'DOWN' && posY.value > 0) posY.value -= 1;

                    playerJumping.value = 1;
                    playerJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                    safeGracePeriod.value = 1;
                    safeGracePeriod.value = withDelay(250, withTiming(0, { duration: 0 }));

                    // Auto-reset the gate after hop duration so next swipe registers
                    isGestureProcessing.value = withDelay(130, withTiming(0, { duration: 0 })) as unknown as boolean;

                    runOnJS(movePlayer)(dir);
                }
            }
        });

    const tap = Gesture.Tap()
        .onEnd(() => {
            'worklet';
            // Only trigger tap if we haven't already processed a move via pan
            if (!isGestureProcessing.value) {
                // Instant optimistic move on UI thread
                posY.value += 1;

                // Smooth jump state management (Log/Lane will handle offset)
                playerJumping.value = 1;
                playerJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                // Instant UI-thread grace period (Lanes handle ridingId)
                safeGracePeriod.value = 1;
                safeGracePeriod.value = withDelay(250, withTiming(0, { duration: 0 }));

                runOnJS(handleTap)();
            }
        });

    // Use Simultaneous instead of Exclusive to remove the 300ms wait period
    const composedGesture = Gesture.Simultaneous(pan, tap);

    return (
        <GestureHandlerRootView style={styles.container}>
            <GestureDetector gesture={composedGesture}>
                <View style={styles.gameArea}>
                    <ScoreDisplay />

                    <Animated.View style={[styles.world, worldStyle]}>
                        {mapLanes
                            // Only render lanes in the visible window (10 behind, 22 ahead of player)
                            // This prevents mounting hundreds of Lane components as the infinite map grows
                            .filter(l => {
                                const py = useGameStore.getState().playerPos.y;
                                return l.index >= py - 10 && l.index <= py + 22;
                            })
                            .map((lane) => {
                                const laneArrayIdx = mapLanes.indexOf(lane);
                                const hasRoadAbove = laneArrayIdx < mapLanes.length - 1 && mapLanes[laneArrayIdx + 1].type === 'road';
                                return (
                                    <Lane
                                        key={lane.id}
                                        type={lane.type}
                                        index={lane.index}
                                        objects={lane.objects}
                                        speed={lane.speed}
                                        direction={lane.direction}
                                        status={status}
                                        posX={posX}
                                        posY={posY}
                                        playerOffsetX={playerOffsetX}
                                        sharedRidingId={sharedRidingId}
                                        playerJumping={playerJumping}
                                        safeGracePeriod={safeGracePeriod}
                                        hasRoadAbove={lane.type === 'road' && hasRoadAbove}
                                    />
                                );
                            })}
                        <Player
                            playerOffsetX={playerOffsetX}
                            posX={posX}
                            posY={posY}
                            status={status}
                        />
                    </Animated.View>

                    {status === 'IDLE' && (
                        <View style={styles.idleOverlay}>
                            <Text style={styles.titleText}>CROSSY ROAD</Text>
                            <TouchableOpacity style={styles.startButton} onPress={startGame}>
                                <Text style={styles.startText}>TAP TO START</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {status === 'GAME_OVER' && (
                        <View style={styles.gameOverOverlay}>
                            <Text style={styles.gameOverText}>GAME OVER</Text>
                            <Text style={styles.finalScoreText}>Score: {useGameStore.getState().score}</Text>
                            <TouchableOpacity style={styles.restartButton} onPress={resetGame}>
                                <Text style={styles.restartText}>TAP TO RESTART</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                </View>
            </GestureDetector>
        </GestureHandlerRootView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#87CEEB',
    },
    gameArea: {
        flex: 1,
        overflow: 'hidden',
    },
    world: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
    },
    score: {
        position: 'absolute',
        top: 50,
        left: 20,
        fontSize: 40,
        fontWeight: 'bold',
        color: 'white',
        zIndex: 100,
    },
    gameOverOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 200,
    },
    gameOverText: {
        fontSize: 48,
        fontWeight: '900',
        color: '#FF4D4D',
        marginBottom: 10,
    },
    finalScoreText: {
        fontSize: 24,
        color: 'white',
        marginBottom: 40,
    },
    restartButton: {
        backgroundColor: '#4CAF50',
        paddingHorizontal: 30,
        paddingVertical: 15,
        borderRadius: 8,
    },
    restartText: {
        color: 'white',
        fontSize: 20,
        fontWeight: 'bold',
    },
    idleOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 300,
    },
    titleText: {
        fontSize: 54,
        fontWeight: '900',
        color: 'white',
        textShadowColor: 'rgba(0, 0, 0, 0.75)',
        textShadowOffset: { width: -1, height: 1 },
        textShadowRadius: 10,
        marginBottom: 50,
    },
    startButton: {
        backgroundColor: '#FFEB3B',
        paddingHorizontal: 40,
        paddingVertical: 20,
        borderRadius: 30,
        elevation: 5,
    },
    startText: {
        color: '#333',
        fontSize: 24,
        fontWeight: 'bold',
    }
});
