import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE } from '../constants/game';

export const Player = () => {
    const playerPos = useGameStore((state) => state.playerPos);

    // Shared values for animation status
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);

    // Update position when store updates
    useEffect(() => {
        const screenPos = gridToScreen(playerPos.x, playerPos.y);
        translateX.value = withSpring(screenPos.x);
        translateY.value = withSpring(screenPos.y);
    }, [playerPos]);

    const animatedStyle = useAnimatedStyle(() => {
        return {
            transform: [
                { translateX: translateX.value },
                { translateY: translateY.value }
            ]
        };
    });

    return (
        <Animated.View style={[styles.player, animatedStyle]} />
    );
};

const styles = StyleSheet.create({
    player: {
        position: 'absolute',
        width: TILE_SIZE,
        height: TILE_SIZE,
        backgroundColor: '#FF5733', // Bright orange player
        borderRadius: 4,
        // Adjust anchor point for isometric look if needed
        zIndex: 10, // Ensure player is above ground
        top: 0,
        left: 0,
        // Add simple shading for 3D effect
        borderBottomWidth: 4,
        borderBottomColor: '#C70039',
    }
});
