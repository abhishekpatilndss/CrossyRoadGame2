import { StyleSheet, View } from 'react-native';
import { TILE_SIZE, GRID_WIDTH, LANE_HEIGHT } from '../constants/game';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    useDerivedValue,
    withSpring,
    withRepeat,
    withTiming,
    useAnimatedReaction,
    runOnJS,
    cancelAnimation,
    SharedValue,
    Easing,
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
    playerGridX: SharedValue<number>;
    playerGridY: SharedValue<number>;
    playerOffsetX: SharedValue<number>;
    sharedRidingId: SharedValue<string | null>;
    isJumping: SharedValue<number>;
    safeGracePeriod: SharedValue<number>;
};

export const Log = ({ id, type, laneIndex, direction, speed = 6000, delay = 0, status, playerGridX, playerGridY, playerOffsetX, sharedRidingId, isJumping, safeGracePeriod }: Props) => {
    const setPlayerOffsetX = useGameStore((state) => state.setPlayerOffsetX);
    const setRidingLogId = useGameStore((state) => state.setRidingLogId);

    const startX = direction === 'RIGHT' ? -TILE_SIZE * 3 : GRID_WIDTH * TILE_SIZE;
    const endX = direction === 'RIGHT' ? GRID_WIDTH * TILE_SIZE : -TILE_SIZE * 3;

    const translateX = useSharedValue(startX);
    const landingLogX = useSharedValue(0);

    // Track movePlayer manually because sharedRidingId prop might update too late across component boundaries
    const lastX = useSharedValue(playerGridX.value);
    const lastY = useSharedValue(playerGridY.value);
    const lastJumping = useSharedValue(isJumping.value);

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

    useAnimatedReaction(
        () => ({
            tx: translateX.value,
            rid: sharedRidingId.value,
            px: playerGridX.value,
            py: playerGridY.value,
            jump: isJumping.value,
        }),
        (cur) => {
            const { tx: currentX, rid: currentRidingId, px: currentPlayerX, py: currentPlayerY, jump: jumping } = cur;
            const isThisLog = currentRidingId === id;

            const isHitTargetLane = (status === 'PLAYING' && laneIndex === currentPlayerY);
            const justLanded = (jumping === 0 && lastJumping.value === 1);

            // Re-sync logic if player moved grid position while on this log
            // OR if they just finished a jump (ensures they land centered on the log slot)
            if (isThisLog && (currentPlayerX !== lastX.value || currentPlayerY !== lastY.value || justLanded)) {
                landingLogX.value = currentX;
            }

            if (currentPlayerY !== lastY.value) {
                if (isThisLog) {
                    sharedRidingId.value = null;
                    runOnJS(setRidingLogId)(null);
                }
                lastY.value = currentPlayerY;
            }
            lastX.value = currentPlayerX;
            lastJumping.value = jumping;

            // CRITICAL: Jumping players shouldn't "catch" a log till they land
            if (isHitTargetLane && jumping === 0) {
                const logWidth = type === 'log' ? TILE_SIZE * 2.5 : TILE_SIZE * 0.9;
                const logCenter = currentX + logWidth / 2;

                // Player's visual center X based on grid coordinates + CURRENT offset
                const playerVisualX = (currentPlayerX * TILE_SIZE) + playerOffsetX.value;
                const playerCenter = playerVisualX + TILE_SIZE / 2;

                // Hit detection logic: Broaden slightly for "Snap-to-Log" feel
                // In Crossy Road, you can land on the edge and still ride.
                const hitThreshold = (logWidth / 2) + (TILE_SIZE * 0.6);
                const isHit = Math.abs(logCenter - playerCenter) < hitThreshold;

                if (isHit) {
                    if (!isThisLog) {
                        // Capture the log's position at the moment of landing
                        const initialLandingX = currentX;
                        sharedRidingId.value = id;
                        runOnJS(setRidingLogId)(id);

                        // SLOT SNAPPING: Find the closest "sitting" spot on the log
                        const logWidth = type === 'log' ? TILE_SIZE * 2.5 : TILE_SIZE * 0.9;

                        // Player X relative to log START
                        const playerPosOnLog = playerCenter - currentX;
                        // Player offset relative to log CENTER
                        const impactOffset = playerPosOnLog - logWidth / 2;

                        // Slots relative to log center
                        const slots = type === 'log' ? [-TILE_SIZE * 0.5, TILE_SIZE * 0.5] : [0];

                        let bestSlot = slots[0];
                        let minDiff = Math.abs(impactOffset - bestSlot);

                        for (let s of slots) {
                            const d = Math.abs(impactOffset - s);
                            if (d < minDiff) {
                                minDiff = d;
                                bestSlot = s;
                            }
                        }

                        // Perfect anchor for this slot
                        const targetAnchor = initialLandingX - bestSlot;

                        // SETTLING ANIMATION: Animate the ANCHOR so the player slides into the slot
                        landingLogX.value = initialLandingX;
                        landingLogX.value = withTiming(targetAnchor, {
                            duration: 250,
                            easing: Easing.out(Easing.quad)
                        });
                    }

                    // Sticky logic: update offset relative to animated anchor
                    playerOffsetX.value = currentX - landingLogX.value;

                } else if (isThisLog) {
                    // Just walked off this specific log
                    sharedRidingId.value = null;
                    runOnJS(setRidingLogId)(null);
                }
            }
        },
        [playerGridX, playerGridY, playerOffsetX, sharedRidingId, isJumping, safeGracePeriod, id, status, laneIndex]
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
                    bottom: LANE_HEIGHT * (type === 'log' ? 0.1 : 0.05),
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
        height: LANE_HEIGHT * 0.7,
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
        height: LANE_HEIGHT * 0.7,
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
