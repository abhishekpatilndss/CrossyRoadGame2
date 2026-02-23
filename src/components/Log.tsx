import { StyleSheet, View } from 'react-native';
import { TILE_SIZE, GRID_WIDTH } from '../constants/game';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withRepeat,
    withTiming,
    useAnimatedReaction,
    runOnJS,
    cancelAnimation,
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';
import React, { useEffect, useMemo } from 'react';

type Props = {
    id: string;
    type: 'log' | 'lilypad';
    laneIndex: number;
    direction: 'LEFT' | 'RIGHT';
    speed?: number;
    delay?: number;
    status: 'IDLE' | 'PLAYING' | 'GAME_OVER';
    playerX: number;
    playerY: number;
};

export const Log: React.FC<Props> = ({
    id,
    type,
    laneIndex,
    direction,
    speed = 6000,
    delay = 0,
    status,
    playerX,
    playerY,
}) => {
    const ridingLogId = useGameStore((state) => state.ridingLogId);
    const setPlayerOffsetX = useGameStore((state) => state.setPlayerOffsetX);
    const setRidingLogId = useGameStore((state) => state.setRidingLogId);

    const startGridX = useMemo(() => (direction === 'RIGHT' ? -5 : GRID_WIDTH + 5), [direction]);
    const endGridX = useMemo(() => (direction === 'RIGHT' ? GRID_WIDTH + 5 : -5), [direction]);

    const startX = useMemo(() => startGridX * TILE_SIZE, [startGridX]);
    const endX = useMemo(() => endGridX * TILE_SIZE, [endGridX]);

    const translateX = useSharedValue(startX);

    useEffect(() => {
        if (status === 'GAME_OVER') {
            cancelAnimation(translateX);
            return;
        }

        cancelAnimation(translateX);
        translateX.value = startX;

        const timeoutId = setTimeout(() => {
            translateX.value = withRepeat(
                withTiming(endX, { duration: speed }),
                -1,
                false
            );
        }, delay);

        return () => clearTimeout(timeoutId);
    }, [startX, endX, speed, delay, status]);

    // Continuous hit-box collision check on UI thread!
    useAnimatedReaction(
        () => ({
            tx: translateX.value,
            rid: ridingLogId
        }),
        (cur) => {
            const { tx: currentX, rid: currentRidingId } = cur;
            if (status === 'PLAYING' && laneIndex === playerY) {
                const playerBaseX = playerX * TILE_SIZE;
                const logWidth = type === 'log' ? TILE_SIZE * 2.5 : TILE_SIZE * 0.9;

                // For lilypads, we want a tighter hit-box
                const hitThreshold = type === 'log' ? logWidth * 0.45 : logWidth * 0.4;

                // Relative center of log vs center of player
                const logCenter = currentX + logWidth / 2;
                const playerCenter = playerBaseX + TILE_SIZE / 2;

                const isHit = Math.abs(logCenter - playerCenter) < hitThreshold;

                if (isHit) {
                    // Calculate movement and update global offset
                    const movement = currentX - startX;
                    runOnJS(setPlayerOffsetX)(movement);

                    if (currentRidingId !== id) {
                        runOnJS(setRidingLogId)(id);
                    }
                } else if (currentRidingId === id) {
                    // Just walked off this specific log
                    runOnJS(setRidingLogId)(null);
                }
            }
        },
        [playerX, playerY, status, laneIndex, startX, id, ridingLogId]
    );

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value }
        ],
    }));

    return (
        <Animated.View
            style={[
                type === 'log' ? styles.log : styles.lilypad,
                {
                    left: 0,
                    bottom: TILE_SIZE * (type === 'log' ? 0.1 : 0.05),
                    zIndex: 8,
                },
                animatedStyle,
            ]}
        >
            {type === 'log' ? (
                <>
                    <View style={styles.logDetail} />
                    <View style={[styles.logDetail, { top: '60%' }]} />
                </>
            ) : (
                <View style={styles.lilypadDetail} />
            )}
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    log: {
        position: 'absolute',
        width: TILE_SIZE * 2.5,
        height: TILE_SIZE * 0.7,
        backgroundColor: '#8B4513',
        borderRadius: 8,
        borderWidth: 2,
        borderColor: '#5D2E0C',
    },
    logDetail: {
        position: 'absolute',
        top: '20%',
        left: '10%',
        width: '80%',
        height: 2,
        backgroundColor: 'rgba(0,0,0,0.2)',
    },
    lilypad: {
        position: 'absolute',
        width: TILE_SIZE * 0.85,
        height: TILE_SIZE * 0.7,
        backgroundColor: '#2E8B57', // Sea Green
        borderRadius: TILE_SIZE * 0.4,
        borderWidth: 2,
        borderColor: '#1E5D3A',
    },
    lilypadDetail: {
        position: 'absolute',
        top: '20%',
        left: '20%',
        width: '60%',
        height: '60%',
        borderLeftWidth: 2,
        borderTopWidth: 2,
        borderColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
    }
});
