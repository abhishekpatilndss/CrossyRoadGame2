import React, { useEffect } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    useDerivedValue,
    withSpring,
    withTiming,
    Easing,
    useAnimatedReaction,
    runOnJS,
    SharedValue,
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE, ISO_SCALE_Y, LANE_HEIGHT } from '../constants/game';

export const Player = ({
    playerOffsetX,
    posX,
    posY,
    status
}: {
    playerOffsetX: SharedValue<number>,
    posX: SharedValue<number>,
    posY: SharedValue<number>,
    status: string
}) => {
    const playerPos = useGameStore((state) => state.playerPos);
    const playerDir = useGameStore((state) => state.playerDir);
    // NOTE: deathCause is handled via store subscription below, not a render-style selector

    // This shared value will now be passed as a prop for ultra-smooth riding
    const offsetValue = playerOffsetX;

    // Remove the subscription-based sync since we're using props now
    /*
    useEffect(() => {
        const unsubscribe = useGameStore.subscribe(state => {
            offsetValue.value = state.playerOffsetX;
        });
        return unsubscribe;
    }, []);
    */

    // Shared values for grid-based position
    // Shared values for graphical position (animated)
    const gridX = useSharedValue(gridToScreen(useGameStore.getState().playerPos.x, 0).x);
    const gridY = useSharedValue(gridToScreen(0, useGameStore.getState().playerPos.y).y);

    // Shared values for animation effects
    const jumpY = useSharedValue(0);
    const scale = useSharedValue(1);
    const squash = useSharedValue(1);
    const tilt = useSharedValue(0); // For directional tilt during hop
    const shadowScale = useSharedValue(1);
    const shadowOpacity = useSharedValue(0.3);
    const scoreOpacity = useSharedValue(0);
    const scoreTranslateY = useSharedValue(0);
    const particleScale = useSharedValue(0);
    const rotation = useSharedValue(0); // 0 = UP, 90 = RIGHT, 180 = DOWN, 270 = LEFT

    // Splash effects for river death
    const splashScale = useSharedValue(0);
    const splashOpacity = useSharedValue(0);

    // 4. Reactive Animation System (Runs entirely on UI thread)
    useAnimatedReaction(
        () => ({
            gx: posX.value,
            gy: posY.value,
            st: status,
        }),
        (cur: { gx: number, gy: number, st: string }, prev: { gx: number, gy: number, st: string } | null | undefined) => {
            if (!prev || (cur.gx === prev.gx && cur.gy === prev.gy)) return;

            const screenPos = gridToScreen(cur.gx, cur.gy);
            const JUMP_DURATION = 150; // Snappy 0.15s

            // 1. Precise Grid Translation
            gridX.value = withTiming(screenPos.x, {
                duration: JUMP_DURATION,
                easing: Easing.out(Easing.quad)
            });
            gridY.value = withTiming(screenPos.y, {
                duration: JUMP_DURATION,
                easing: Easing.out(Easing.quad)
            });

            // 2. Parabolic Hop Arc
            jumpY.value = withTiming(-LANE_HEIGHT * 0.6, {
                duration: JUMP_DURATION * 0.5,
                easing: Easing.out(Easing.quad)
            }, () => {
                jumpY.value = withTiming(0, {
                    duration: JUMP_DURATION * 0.5,
                    easing: Easing.in(Easing.quad)
                }, (finished) => {
                    if (finished) {
                        particleScale.value = 1;
                        particleScale.value = withTiming(0, { duration: 300 });
                    }
                });
            });

            // 3. Effects (Tilt, Squash)
            tilt.value = withTiming(8, { duration: JUMP_DURATION * 0.4 }, () => {
                tilt.value = withTiming(0, { duration: JUMP_DURATION * 0.6 });
            });

            squash.value = withTiming(1.2, { duration: JUMP_DURATION * 0.3 }, () => {
                squash.value = withTiming(0.8, { duration: JUMP_DURATION * 0.4 }, () => {
                    squash.value = withTiming(1, { duration: JUMP_DURATION * 0.3 });
                });
            });

            // 4. Score feedback (forward moves only)
            if (cur.gy > prev.gy) {
                scoreOpacity.value = 1;
                scoreTranslateY.value = 0;
                scoreTranslateY.value = withTiming(-40, { duration: 400 });
                scoreOpacity.value = withTiming(0, { duration: 400 });
            }
        },
        [posX, posY] // Removed playerOffsetX, status, isDead as they are not directly used in the reaction's logic or derived from props
    );

    // Sync initial positions once or if shared values are reset
    useEffect(() => {
        const screenPos = gridToScreen(playerPos.x, playerPos.y);
        gridX.value = screenPos.x;
        gridY.value = screenPos.y;
    }, []);

    // Dynamic Shadow state based on height
    useDerivedValue(() => {
        // As jumpY goes negative (up), shadow gets smaller and clearer
        const heightFactor = Math.abs(jumpY.value) / (LANE_HEIGHT * 0.6);
        shadowScale.value = 1 - heightFactor * 0.4;
        shadowOpacity.value = 0.3 - heightFactor * 0.2;
    });

    // Update rotation based on player direction
    useEffect(() => {
        const dirMap = { UP: 0, RIGHT: 90, DOWN: 180, LEFT: 270 };
        rotation.value = withSpring(dirMap[playerDir], { damping: 20 });
    }, [playerDir]);

    // Death animation: subscribe directly to the store so it fires the INSTANT
    // setGameOver('car') is called — independent of React re-render timing.
    useEffect(() => {
        const unsub = useGameStore.subscribe((state, prevState) => {
            if (
                state.status === 'GAME_OVER' &&
                (state.deathCause === 'car' || state.deathCause === 'train' || state.deathCause === 'water') &&
                prevState.status !== 'GAME_OVER'
            ) {
                if (state.deathCause === 'water') {
                    // SINK & SPLASH Animation
                    // 1. Fox sinks into the water and shrinks
                    jumpY.value = withTiming(LANE_HEIGHT * 0.8, { duration: 300, easing: Easing.in(Easing.ease) });
                    scale.value = withTiming(0, { duration: 300 });
                    // 2. Play splash ripple
                    splashOpacity.value = 1;
                    splashScale.value = 0.2;
                    splashScale.value = withTiming(2, { duration: 600, easing: Easing.out(Easing.ease) });
                    splashOpacity.value = withTiming(0, { duration: 600 });
                } else {
                    // SQUASH Flat Animation (Car or Train)
                    const isTrain = state.deathCause === 'train';
                    const targetSquash = isTrain ? 0.05 : 0.15;
                    const targetY = isTrain ? LANE_HEIGHT * 0.35 : LANE_HEIGHT * 0.32;

                    squash.value = withSpring(targetSquash, { damping: 8, stiffness: 180 });
                    jumpY.value = withSpring(targetY, { damping: 8, stiffness: 180 });
                }
            } else if (
                (state.status === 'IDLE' || state.status === 'PLAYING') &&
                prevState.status === 'GAME_OVER'
            ) {
                // RESTORE on restart
                if (squash.value < 0.5) {
                    squash.value = withTiming(1, { duration: 120 });
                    jumpY.value = withTiming(0, { duration: 120 });
                }
                if (scale.value < 1) {
                    scale.value = withTiming(1, { duration: 150 });
                    jumpY.value = withTiming(0, { duration: 150 });
                }
            }
        });
        return unsub;
    }, []);

    const animatedStyle = useAnimatedStyle(() => {
        const isRight = playerDir === 'RIGHT';
        const isLeft = playerDir === 'LEFT';

        // When squashed heavily (death), cap the width expansion so it's a realistic splat
        const currentSquash = squash.value;
        const currentScaleX = currentSquash < 0.08 ? 3.5 : (currentSquash < 0.5 ? 2.5 : (1 / currentSquash));

        return {
            transform: [
                { translateX: gridX.value + offsetValue.value },
                { translateY: gridY.value + jumpY.value },
                // Directional tilt + wobbling
                { rotate: `${(rotation.value * 0.05) + (isRight ? tilt.value : isLeft ? -tilt.value : 0)}deg` },
                { scale: scale.value },
                { scaleY: currentSquash },
                { scaleX: currentScaleX } // Cap width expansion
            ],
            // Dynamic zIndex based on depth to handle overlap correctly
            // (1000 - y) * 10 matches Lane resolution, then +5 ensures we are ABOVE our lane's obstacles (cars/logs)
            // but BELOW the lane in front (y-1)
            zIndex: ((1000 - playerPos.y) * 10) + (playerDir === 'DOWN' ? 6 : 4)
        };
    });

    const shadowStyle = useAnimatedStyle(() => ({
        transform: [{ scale: shadowScale.value }],
        opacity: shadowOpacity.value
    }));

    const scoreStyle = useAnimatedStyle(() => ({
        opacity: scoreOpacity.value,
        transform: [{ translateY: scoreTranslateY.value }]
    }));

    const particleStyle = useAnimatedStyle(() => ({
        transform: [{ scale: particleScale.value }],
        opacity: particleScale.value
    }));

    const splashStyle = useAnimatedStyle(() => ({
        transform: [{ scale: splashScale.value }, { rotateX: '60deg' }], // Match isometric perspective
        opacity: splashOpacity.value
    }));

    const isUp = playerDir === 'UP';
    const isDown = playerDir === 'DOWN';
    const isRight = playerDir === 'RIGHT';
    const isLeft = playerDir === 'LEFT';

    return (
        <Animated.View style={[
            styles.playerContainer,
            animatedStyle,
        ]}>
            {/* 3D Voxel Fox Construction */}

            {/* Tail visibility and position based on direction */}
            <View style={[
                styles.foxTail,
                isUp && { bottom: -4, alignSelf: 'center', transform: [{ rotate: '0deg' }], zIndex: 30 },
                isDown && { bottom: 2, left: '25%', transform: [{ rotate: '45deg' }], opacity: 0.6 },
                isRight && { left: -6, bottom: 4, transform: [{ rotate: '-20deg' }] },
                isLeft && { right: -6, bottom: 4, transform: [{ rotate: '20deg' }] },
            ]} />

            <View style={styles.foxBody}>
                {/* Side Shading - changes based on light source (assume light from top-left) */}
                <View style={[
                    styles.foxBodySide,
                    isLeft && { left: -2, right: undefined },
                    isUp && { height: '100%', top: 0 }
                ]} />

                <View style={[
                    styles.foxHead,
                    isRight && { left: '25%' },
                    isLeft && { left: '-5%' },
                    isUp && { top: -LANE_HEIGHT * 0.3 }
                ]}>
                    {/* Ears */}
                    <View style={[styles.ear, styles.earLeft]} />
                    <View style={[styles.ear, styles.earRight]} />

                    {/* Face features based on direction */}
                    {isDown && (
                        <View style={styles.faceFront}>
                            <View style={styles.muzzle} />
                            <View style={styles.eyeLeft} />
                            <View style={styles.eyeRight} />
                        </View>
                    )}
                    {isRight && (
                        <View style={styles.faceSideRight}>
                            <View style={[styles.muzzle, { right: -4, width: '40%' }]} />
                            <View style={[styles.eyeRight, { right: 6 }]} />
                        </View>
                    )}
                    {isLeft && (
                        <View style={styles.faceSideLeft}>
                            <View style={[styles.muzzle, { left: -4, width: '40%' }]} />
                            <View style={[styles.eyeLeft, { left: 6 }]} />
                        </View>
                    )}
                    {/* facing UP: back of the head, no features */}
                </View>
            </View>

            {/* Juice: Landing Particles */}
            <Animated.View style={[styles.particles, particleStyle]}>
                <View style={[styles.particle, { left: -10 }]} />
                <View style={[styles.particle, { right: -10 }]} />
            </Animated.View>

            {/* Juice: Dynamic Shadow */}
            <Animated.View style={[styles.shadow, shadowStyle]} />

            {/* Juice: Floating Score feedback */}
            <Animated.View style={[styles.floatingScore, scoreStyle]}>
                <Text style={styles.scoreText}>+1</Text>
            </Animated.View>

            {/* Juice: River Splash Ripple */}
            <Animated.View style={[styles.splashRing, splashStyle]} />
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    playerContainer: {
        position: 'absolute',
        width: TILE_SIZE,
        height: LANE_HEIGHT,
        alignItems: 'center',
        justifyContent: 'center',
    },
    foxBody: {
        width: TILE_SIZE * 0.65,
        height: LANE_HEIGHT * 0.55,
        backgroundColor: '#E67E22', // Fox Orange
        borderRadius: 4,
        position: 'relative',
        zIndex: 10,
        borderBottomWidth: 5,
        borderBottomColor: '#D35400', // Darker bottom for 3D
    },
    foxBodySide: {
        position: 'absolute',
        right: -3,
        top: 2,
        width: 5,
        height: '90%',
        backgroundColor: '#D35400',
        borderRadius: 2,
    },
    foxHead: {
        position: 'absolute',
        top: -LANE_HEIGHT * 0.3,
        left: '10%',
        width: '85%',
        height: LANE_HEIGHT * 0.45,
        backgroundColor: '#E67E22',
        borderRadius: 4,
        zIndex: 20,
        borderBottomWidth: 4,
        borderBottomColor: '#D35400',
    },
    ear: {
        position: 'absolute',
        top: -8,
        width: 10,
        height: 12,
        backgroundColor: '#D35400',
        borderRadius: 2,
    },
    earLeft: {
        left: 3,
    },
    earRight: {
        right: 3,
    },
    faceFront: {
        flex: 1,
    },
    muzzle: {
        position: 'absolute',
        bottom: 3,
        alignSelf: 'center',
        width: '65%',
        height: 10,
        backgroundColor: '#ECF0F1', // White muzzle
        borderRadius: 3,
    },
    eyeLeft: {
        position: 'absolute',
        top: 8,
        left: 5,
        width: 5,
        height: 5,
        backgroundColor: '#2C3E50',
        borderRadius: 2,
    },
    eyeRight: {
        position: 'absolute',
        top: 8,
        right: 5,
        width: 5,
        height: 5,
        backgroundColor: '#2C3E50',
        borderRadius: 2,
    },
    faceSideRight: {
        flex: 1,
    },
    faceSideLeft: {
        flex: 1,
    },
    foxTail: {
        position: 'absolute',
        bottom: LANE_HEIGHT * 0.1,
        width: 14,
        height: 20,
        backgroundColor: '#E67E22', // Orange base
        borderRadius: 6,
        zIndex: 5,
        borderRightWidth: 4,
        borderRightColor: '#D35400',
        borderBottomWidth: 3,
        borderBottomColor: '#D35400',
    },
    shadow: {
        position: 'absolute',
        bottom: 2,
        width: TILE_SIZE * 0.7,
        height: TILE_SIZE * 0.35,
        backgroundColor: 'black',
        borderRadius: TILE_SIZE,
    },
    particles: {
        position: 'absolute',
        bottom: 0,
        width: TILE_SIZE,
        height: 10,
        flexDirection: 'row',
        justifyContent: 'center',
    },
    particle: {
        width: 6,
        height: 6,
        backgroundColor: 'rgba(255,255,255,0.6)',
        borderRadius: 1,
        position: 'absolute',
    },
    floatingScore: {
        position: 'absolute',
        top: -40,
        zIndex: 100,
    },
    scoreText: {
        color: '#FFD700',
        fontSize: 20,
        fontWeight: '900',
        textShadowColor: 'black',
        textShadowOffset: { width: 1, height: 1 },
        textShadowRadius: 2,
    },
    splashRing: {
        position: 'absolute',
        bottom: 0,
        width: TILE_SIZE * 1.5,
        height: TILE_SIZE * 1.5,
        borderRadius: TILE_SIZE,
        borderWidth: 4,
        borderColor: '#00FFFF',
        zIndex: 5,
    },
});
