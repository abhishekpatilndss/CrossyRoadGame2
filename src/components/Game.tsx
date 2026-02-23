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

    // Sync scrollValue with store without re-rendering component
    useEffect(() => {
        const unsubscribe = useGameStore.subscribe(
            (state) => {
                scrollValue.value = state.cameraScrollY;
                // Sync grid values without re-rendering Game
                playerGridX.value = state.playerPos.x;
                playerGridY.value = state.playerPos.y;
            }
        );
        return unsubscribe;
    }, []);

    // 2. Dimensions & Shared Values
    const { width: SCREEN_WIDTH, height: COMP_SCREEN_HEIGHT } = Dimensions.get('window');

    const cameraX = useSharedValue(0);
    const cameraY = useSharedValue(0);
    const playerGridX = useSharedValue(useGameStore.getState().playerPos.x);
    const playerGridY = useSharedValue(useGameStore.getState().playerPos.y);
    const playerOffsetX = useSharedValue(useGameStore.getState().playerOffsetX);
    const sharedRidingId = useSharedValue<string | null>(null); // UI-thread master for riding state
    const safeGracePeriod = useSharedValue(0);
    const isJumping = useSharedValue(0);

    // Initial values from store (one-time on mount or status change)
    const initialPos = useRef(useGameStore.getState().playerPos).current;
    if (playerGridX.value === 0 && playerGridY.value === 0 && initialPos.y !== 0) {
        playerGridX.value = initialPos.x;
        playerGridY.value = initialPos.y;
    }

    // 3. Continuous Drowning & Screen-Off Check
    useAnimatedReaction(
        () => ({
            py: playerGridY.value,
            rid: sharedRidingId.value, // Use UI-thread state
            st: status as string,
            safe: safeGracePeriod.value,
            px: playerGridX.value,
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
                        runOnJS(setGameOver)();
                    }
                } else if (isOffScreenX && cur.rid !== null) {
                    // Even on non-river lanes, if riding, check if off-screen? 
                    // (Actually logs/cars only in specific lanes, but safe to check)
                    runOnJS(setGameOver)();
                }
            }
        },
        [mapLanes, setGameOver]
    );

    // 4. Camera management (Vertical follows jumps, Horizontal follows riding)
    useAnimatedReaction(
        () => ({
            gx: playerGridX.value,
            gy: playerGridY.value,
            ox: playerOffsetX.value,
        }),
        (cur) => {
            const screenPos = gridToScreen(cur.gx, cur.gy);
            const totalX = screenPos.x + cur.ox;

            cameraX.value = withSpring(totalX, { damping: 30, stiffness: 200 });
            cameraY.value = withSpring(screenPos.y, { damping: 30, stiffness: 200 });
        },
        [playerGridX, playerGridY, playerOffsetX]
    );

    // 5. Game Clock / Tick
    useEffect(() => {
        if (status !== 'PLAYING') return;

        const interval = setInterval(() => {
            tick();
        }, 16); // ~60fps logic tick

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
                    if (dir === 'LEFT' && playerGridX.value > 0) playerGridX.value -= 1;
                    if (dir === 'RIGHT' && playerGridX.value < GRID_WIDTH - 1) playerGridX.value += 1;

                    // Smooth slide back to center during jump
                    isJumping.value = 1;
                    playerOffsetX.value = withTiming(0, {
                        duration: 150,
                        easing: Easing.out(Easing.quad)
                    });
                    isJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                    runOnJS(movePlayer)(dir);
                } else {
                    const dir = translationY > 0 ? 'DOWN' : 'UP';
                    // Instant optimistic move on UI thread (Y only goes up/forward usually, but handle both)
                    if (dir === 'UP') playerGridY.value += 1;
                    if (dir === 'DOWN' && playerGridY.value > 0) playerGridY.value -= 1;

                    // Smooth slide back to center during jump
                    isJumping.value = 1;
                    playerOffsetX.value = withTiming(0, {
                        duration: 150,
                        easing: Easing.out(Easing.quad)
                    });
                    isJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                    // Instant UI-thread grace period
                    sharedRidingId.value = null;
                    safeGracePeriod.value = 1;
                    safeGracePeriod.value = withDelay(250, withTiming(0, { duration: 0 }));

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
                playerGridY.value += 1;

                // Smooth slide back to center during jump
                isJumping.value = 1;
                playerOffsetX.value = withTiming(0, {
                    duration: 150,
                    easing: Easing.out(Easing.quad)
                });
                isJumping.value = withDelay(150, withTiming(0, { duration: 0 }));

                // Instant UI-thread grace period
                sharedRidingId.value = null;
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
                        {mapLanes.map((lane, i) => {
                            const hasRoadAbove = i < mapLanes.length - 1 && mapLanes[i + 1].type === 'road';
                            return (
                                <Lane
                                    key={lane.id}
                                    type={lane.type}
                                    index={lane.index}
                                    objects={lane.objects}
                                    speed={lane.speed}
                                    direction={lane.direction}
                                    status={status}
                                    playerGridX={playerGridX}
                                    playerGridY={playerGridY}
                                    playerOffsetX={playerOffsetX}
                                    sharedRidingId={sharedRidingId}
                                    isJumping={isJumping}
                                    safeGracePeriod={safeGracePeriod}
                                    hasRoadAbove={lane.type === 'road' && i < mapLanes.length - 1 && mapLanes[i + 1].type === 'road'}
                                />
                            );
                        })}
                        <Player
                            playerOffsetX={playerOffsetX}
                            gridXValue={playerGridX}
                            gridYValue={playerGridY}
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
