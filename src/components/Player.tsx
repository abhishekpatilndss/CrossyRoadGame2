import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming,
    Easing,
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE, ISO_SCALE_Y } from '../constants/game';

export const Player = () => {
    const playerPos = useGameStore((state) => state.playerPos);
    const playerDir = useGameStore((state) => state.playerDir);

    const offsetValue = useSharedValue(useGameStore.getState().playerOffsetX);

    useEffect(() => {
        const unsubscribe = useGameStore.subscribe(state => {
            offsetValue.value = state.playerOffsetX;
        });
        return unsubscribe;
    }, []);

    // Shared values for grid-based position
    const gridX = useSharedValue(0);
    const gridY = useSharedValue(0);

    // Shared values for animation effects
    const jumpY = useSharedValue(0);
    const scale = useSharedValue(1);
    const squash = useSharedValue(1);
    const rotation = useSharedValue(0); // 0 = UP, 90 = RIGHT, 180 = DOWN, 270 = LEFT

    // Update position when player moves on the grid
    useEffect(() => {
        const screenPos = gridToScreen(playerPos.x, playerPos.y);
        const JUMP_DURATION = 150; // Ultra-snappy 0.15s

        // 1. Precise Grid Translation (Instant start)
        gridX.value = withTiming(screenPos.x, {
            duration: JUMP_DURATION,
            easing: Easing.out(Easing.quad)
        });
        gridY.value = withTiming(screenPos.y, {
            duration: JUMP_DURATION,
            easing: Easing.out(Easing.quad)
        });

        // 2. Parabolic Hop Arc
        jumpY.value = withTiming(-TILE_SIZE * 0.5, {
            duration: JUMP_DURATION * 0.5,
            easing: Easing.out(Easing.quad)
        }, () => {
            jumpY.value = withTiming(0, {
                duration: JUMP_DURATION * 0.5,
                easing: Easing.in(Easing.quad)
            });
        });

        // 3. Minimal squash/stretch for feedback
        squash.value = withTiming(0.85, { duration: JUMP_DURATION * 0.2 }, () => {
            squash.value = withTiming(1, { duration: JUMP_DURATION * 0.4 });
        });

    }, [playerPos]); // ONLY trigger on grid movement

    // Update rotation
    useEffect(() => {
        const dirMap = {
            UP: 0,
            RIGHT: 90,
            DOWN: 180,
            LEFT: 270
        };
        const targetRotation = dirMap[playerDir];
        rotation.value = withSpring(targetRotation, { damping: 20 });
    }, [playerDir]);

    const animatedStyle = useAnimatedStyle(() => {
        return {
            transform: [
                { translateX: gridX.value + offsetValue.value },
                { translateY: gridY.value + jumpY.value },
                { rotate: `${rotation.value}deg` },
                { scaleY: scale.value },
                { scaleX: squash.value }
            ]
        };
    });

    return (
        <Animated.View style={[
            styles.player,
            animatedStyle,
            { zIndex: 1000 - playerPos.y + 1 } // +1 to ensure player is slightly above the current lane
        ]}>
            <View style={styles.beak} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    player: {
        position: 'absolute',
        width: TILE_SIZE * 0.8,
        height: TILE_SIZE * 0.8,
        backgroundColor: '#FF5733', // Bright orange player
        borderRadius: 4,
        // zIndex is set dynamically above
        top: -TILE_SIZE * 0.4, // Sit on the tile
        left: TILE_SIZE * 0.1, // Center within the 100% tile width
        // Add simple shading for 3D effect
        borderBottomWidth: 4,
        borderBottomColor: '#C70039',
    },
    beak: {
        position: 'absolute',
        top: -4,
        left: '25%',
        width: '50%',
        height: 8,
        backgroundColor: '#FFEB3B', // Yellow beak
        borderTopLeftRadius: 4,
        borderTopRightRadius: 4,
    }
});
