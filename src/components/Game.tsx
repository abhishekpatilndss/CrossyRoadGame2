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
} from 'react-native-reanimated';
import { Player } from './Player';
import { Lane } from './Lane';
import { gridToScreen } from '../utils/projection';
import { useGameStore } from '../store/gameStore';
import { TILE_SIZE, ISO_SCALE_Y } from '../constants/game';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const Game = () => {
    // 1. Consolidated Store subscriptions
    const {
        movePlayer,
        score,
        mapLanes,
        playerPos,
        status,
        ridingLogId,
        resetGame,
        setGameOver,
        tick,
        handleTap,
        startGame,
    } = useGameStore(useShallow((state) => ({
        movePlayer: state.movePlayer,
        score: state.score,
        mapLanes: state.mapLanes,
        playerPos: state.playerPos,
        status: state.status,
        ridingLogId: state.ridingLogId,
        resetGame: state.resetGame,
        setGameOver: state.setGameOver,
        tick: state.tick,
        handleTap: state.handleTap,
        startGame: state.startGame,
        // Removed cameraScrollY from here to prevent re-renders on every tick
    })));

    const scrollValue = useSharedValue(useGameStore.getState().cameraScrollY);

    // Sync scrollValue with store without re-rendering component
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
    const safeGracePeriod = useSharedValue(0);

    // 3. Continuous Drowning Check
    useAnimatedReaction(
        () => ({
            py: playerPos.y,
            rid: ridingLogId,
            st: status as string,
            safe: safeGracePeriod.value
        }),
        (cur: { py: number, rid: string | null, st: string, safe: number }) => {
            if (cur.st === 'PLAYING' && cur.safe === 0) {
                const lane = mapLanes.find(l => l.index === cur.py);
                if (lane && lane.type === 'river' && cur.rid === null) {
                    runOnJS(setGameOver)();
                }
            }
        },
        [mapLanes, setGameOver]
    );

    // 4. Camera and Grace Period management
    useEffect(() => {
        const targetPos = gridToScreen(playerPos.x, playerPos.y);

        // Ultra-responsive follow for snappy feel
        cameraX.value = withSpring(targetPos.x, { damping: 30, stiffness: 200 });
        cameraY.value = withSpring(targetPos.y, { damping: 30, stiffness: 200 });

        safeGracePeriod.value = 1;
        const timer = setTimeout(() => {
            safeGracePeriod.value = 0;
        }, 80);

        return () => clearTimeout(timer);
    }, [playerPos.x, playerPos.y]);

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
    const isMoving = useRef(false);

    const pan = Gesture.Pan()
        .runOnJS(true)
        .onStart(() => {
            isMoving.current = false;
        })
        .onUpdate((e) => {
            if (isMoving.current) return;
            const { translationX, translationY } = e;
            const threshold = 10;

            if (Math.abs(translationX) > threshold || Math.abs(translationY) > threshold) {
                isMoving.current = true;
                if (Math.abs(translationX) > Math.abs(translationY)) {
                    translationX > 0 ? movePlayer('RIGHT') : movePlayer('LEFT');
                } else {
                    translationY > 0 ? movePlayer('DOWN') : movePlayer('UP');
                }
            }
        });

    const tap = Gesture.Tap()
        .runOnJS(true)
        .onEnd(() => {
            // Only trigger tap if we haven't already processed a move via pan
            if (!isMoving.current) {
                handleTap();
            }
        });

    // Use Simultaneous instead of Exclusive to remove the 300ms wait period
    const composedGesture = Gesture.Simultaneous(pan, tap);

    return (
        <GestureHandlerRootView style={styles.container}>
            <GestureDetector gesture={composedGesture}>
                <View style={styles.gameArea}>
                    <Text style={styles.score}>{score}</Text>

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
                                    playerY={playerPos.y}
                                    playerX={playerPos.x}
                                    hasRoadAbove={hasRoadAbove}
                                />
                            );
                        })}
                        <Player />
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
                            <Text style={styles.finalScoreText}>Score: {score}</Text>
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
