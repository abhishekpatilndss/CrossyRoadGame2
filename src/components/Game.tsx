import React, { useEffect } from 'react';
import { View, StyleSheet, Text, Dimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Player } from './Player';
import { Lane } from './Lane';
import { useGameStore } from '../store/gameStore';
import { TILE_SIZE, ISO_SCALE_Y } from '../constants/game';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const Game = () => {
    const movePlayer = useGameStore((state) => state.movePlayer);
    const score = useGameStore((state) => state.score);
    const mapLanes = useGameStore((state) => state.mapLanes);
    const playerPos = useGameStore((state) => state.playerPos);

    // Camera animation
    const cameraY = useSharedValue(0);

    useEffect(() => {
        // Basic camera follow logic
        // We want the camera to focus on the player, or slightly ahead
        // Player Y * TileHeight is the visual "downward" offset on screen
        const tileHeight = TILE_SIZE * ISO_SCALE_Y;
        const targetY = playerPos.y * tileHeight;

        cameraY.value = withSpring(targetY, { damping: 20 });
    }, [playerPos]);

    const worldStyle = useAnimatedStyle(() => {
        return {
            transform: [
                { translateY: cameraY.value * -1 + 200 } // Offset to keep player visible
            ]
        };
    });

    // Gestures
    const tap = Gesture.Tap().onEnd(() => movePlayer('UP'));
    const pan = Gesture.Pan()
        .onEnd((e) => {
            const { translationX, translationY } = e;
            if (Math.abs(translationX) > Math.abs(translationY)) {
                translationX > 0 ? movePlayer('RIGHT') : movePlayer('LEFT');
            } else {
                translationY > 0 ? movePlayer('DOWN') : movePlayer('UP');
            }
        });

    const composedGesture = Gesture.Exclusive(pan, tap);

    return (
        <GestureHandlerRootView style={styles.container}>
            <GestureDetector gesture={composedGesture}>
                <View style={styles.gameArea}>
                    <Text style={styles.score}>{score}</Text>

                    <Animated.View style={[styles.world, worldStyle]}>
                        {mapLanes.map((lane) => (
                            <Lane key={lane.id} type={lane.type} index={lane.index} />
                        ))}
                        <Player />
                    </Animated.View>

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
    }
});
