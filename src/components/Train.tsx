import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { TILE_SIZE, GRID_WIDTH, LANE_HEIGHT } from '../constants/game';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withRepeat,
    withSequence,
    withTiming,
    useAnimatedReaction,
    runOnJS,
    cancelAnimation,
    SharedValue,
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';

const WAGON_WIDTH = TILE_SIZE * 1.8;
const WAGON_GAP = 4;
const NUM_WAGONS = 3;
// Total train length: loco + wagons + gaps
const LOCO_WIDTH = TILE_SIZE * 2.2;
const TRAIN_TOTAL_WIDTH = LOCO_WIDTH + NUM_WAGONS * (WAGON_WIDTH + WAGON_GAP);

type Props = {
    laneIndex: number;
    direction: 'LEFT' | 'RIGHT';
    speed?: number;
    delay?: number;
    status: 'IDLE' | 'PLAYING' | 'GAME_OVER';
    posX: SharedValue<number>;
    posY: SharedValue<number>;
    id?: string;
    warningSignal?: SharedValue<number>;
};

export const Train: React.FC<Props> = ({
    id,
    laneIndex,
    direction,
    speed = 2000,  // ~2 s to cross the screen
    delay = 0,
    status,
    posX,
    posY,
    warningSignal,
}) => {
    const setGameOver = useGameStore((state) => state.setGameOver);

    // Train starts fully off-screen (accounting for total train width)
    const offscreenBuffer = TRAIN_TOTAL_WIDTH + GRID_WIDTH * TILE_SIZE;
    const startX = direction === 'RIGHT' ? -offscreenBuffer : GRID_WIDTH * TILE_SIZE + offscreenBuffer;
    const endX = direction === 'RIGHT' ? GRID_WIDTH * TILE_SIZE + offscreenBuffer : -offscreenBuffer;

    const translateX = useSharedValue(startX);

    useEffect(() => {
        if (status === 'GAME_OVER') {
            cancelAnimation(translateX);
            return;
        }

        cancelAnimation(translateX);
        translateX.value = startX;

        const CROSS_DURATION = speed;   // how long to cross the screen
        const WAIT_BETWEEN = 7000;     // 7 s gap between trains
        const WARNING_BEFORE = 2500;    // signal turns ON 2.5 s before arrival

        const timeoutId = setTimeout(() => {
            translateX.value = withRepeat(
                withSequence(
                    // 1. Cross the screen
                    withTiming(endX, { duration: CROSS_DURATION }),
                    // 2. Instantly jump back to start position (off-screen)
                    withTiming(startX, { duration: 0 }),
                    // 3. Wait 7 seconds off-screen before next pass
                    withTiming(startX, { duration: WAIT_BETWEEN }),
                ),
                -1,
                false
            );

            // Sync warning signal with the same 9s cycle:
            // Phase 1: ON for CROSS_DURATION (train crossing)
            // Phase 2: OFF for (WAIT_BETWEEN - WARNING_BEFORE) (train far away)
            // Phase 3: ON for WARNING_BEFORE (2.5s warning before arrival)
            if (warningSignal) {
                warningSignal.value = withRepeat(
                    withSequence(
                        withTiming(1, { duration: CROSS_DURATION }),              // ON while crossing
                        withTiming(0, { duration: 0 }),                            // instant OFF
                        withTiming(0, { duration: WAIT_BETWEEN - WARNING_BEFORE }),// OFF during idle
                        withTiming(1, { duration: 0 }),                            // instant ON
                        withTiming(1, { duration: WARNING_BEFORE }),               // ON for warning
                    ),
                    -1,
                    false
                );
            }
        }, delay);

        return () => clearTimeout(timeoutId);
    }, [startX, endX, speed, delay, status]);

    // Collision detection on UI thread
    useAnimatedReaction(
        () => ({
            tx: translateX.value,
            px: posX.value,
            py: posY.value,
        }),
        (cur) => {
            const { tx: currentX, px: currentPlayerX, py: currentPlayerY } = cur;
            if (status !== 'PLAYING' || laneIndex !== currentPlayerY) return;

            const playerPixelX = currentPlayerX * TILE_SIZE;
            // Train hit box spans its full length
            // For RIGHT-moving train, front is currentX + TRAIN_TOTAL_WIDTH, back is currentX
            // For LEFT-moving, front is currentX, back is currentX + TRAIN_TOTAL_WIDTH
            const trainLeft = direction === 'RIGHT' ? currentX : currentX - TRAIN_TOTAL_WIDTH + TILE_SIZE;
            const trainRight = trainLeft + TRAIN_TOTAL_WIDTH;

            // Player center is at playerPixelX; player half-width is TILE_SIZE*0.4
            const playerLeft = playerPixelX - TILE_SIZE * 0.4;
            const playerRight = playerPixelX + TILE_SIZE * 0.4;

            if (playerRight > trainLeft && playerLeft < trainRight) {
                runOnJS(setGameOver)('train');
            }
        },
        [posX, posY, id, status, laneIndex, setGameOver, direction]
    );

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    const isRight = direction === 'RIGHT';

    return (
        <Animated.View style={[styles.trainContainer, { left: 0, bottom: LANE_HEIGHT * 0.08 }, animatedStyle]}>
            {/* Locomotive / Engine */}
            <View style={[styles.locomotive, isRight ? { marginRight: WAGON_GAP } : { marginLeft: WAGON_GAP }]}>
                {/* Cab roof */}
                <View style={styles.cab} />
                {/* Chimney smoke stack */}
                <View style={[styles.chimney, isRight ? { left: 8 } : { right: 8 }]} />
                {/* Headlight */}
                <View style={[styles.headlight, isRight ? { right: 4 } : { left: 4 }]} />
                {/* Windows */}
                <View style={[styles.locoWindow, isRight ? { right: 16 } : { left: 16 }]} />
                {/* Wheels */}
                <View style={[styles.bigWheel, { left: 10 }]} />
                <View style={[styles.bigWheel, { left: 36 }]} />
                <View style={[styles.smallWheel, { right: 8 }]} />
            </View>

            {/* Wagons */}
            {Array.from({ length: NUM_WAGONS }).map((_, i) => (
                <View
                    key={`wagon-${i}`}
                    style={[
                        styles.wagon,
                        { marginRight: i < NUM_WAGONS - 1 ? WAGON_GAP : 0 },
                        // Alternate wagon colors for variety
                        { backgroundColor: i % 2 === 0 ? '#8B4513' : '#A0522D' },
                    ]}
                >
                    {/* Wagon window */}
                    <View style={styles.wagonWindow} />
                    {/* Wagon wheels */}
                    <View style={[styles.wagonWheel, { left: 6 }]} />
                    <View style={[styles.wagonWheel, { right: 6 }]} />
                </View>
            ))}
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    trainContainer: {
        position: 'absolute',
        flexDirection: 'row',
        alignItems: 'flex-end',
        zIndex: 15,
    },
    locomotive: {
        width: LOCO_WIDTH,
        height: LANE_HEIGHT * 0.9,
        backgroundColor: '#2C2C2C',
        borderRadius: 6,
        borderWidth: 2,
        borderColor: '#111',
        position: 'relative',
        overflow: 'visible',
    },
    cab: {
        position: 'absolute',
        top: -LANE_HEIGHT * 0.22,
        left: '30%',
        right: 0,
        height: LANE_HEIGHT * 0.3,
        backgroundColor: '#3D3D3D',
        borderTopLeftRadius: 4,
        borderTopRightRadius: 4,
        borderWidth: 1,
        borderColor: '#111',
    },
    chimney: {
        position: 'absolute',
        top: -LANE_HEIGHT * 0.3,
        width: 8,
        height: LANE_HEIGHT * 0.2,
        backgroundColor: '#1A1A1A',
        borderRadius: 3,
        borderTopWidth: 2,
        borderTopColor: '#666',
    },
    headlight: {
        position: 'absolute',
        top: '30%',
        width: 8,
        height: 8,
        backgroundColor: '#FFD700',
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#FFA500',
        // Glow effect via shadow
        shadowColor: '#FFD700',
        shadowOpacity: 0.8,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 0 },
    },
    locoWindow: {
        position: 'absolute',
        top: 6,
        width: 14,
        height: LANE_HEIGHT * 0.4,
        backgroundColor: '#87CEEB',
        borderRadius: 2,
        borderWidth: 1,
        borderColor: '#5B92E5',
    },
    bigWheel: {
        position: 'absolute',
        bottom: -5,
        width: 14,
        height: 14,
        backgroundColor: '#555',
        borderRadius: 7,
        borderWidth: 2,
        borderColor: '#888',
    },
    smallWheel: {
        position: 'absolute',
        bottom: -4,
        width: 10,
        height: 10,
        backgroundColor: '#555',
        borderRadius: 5,
        borderWidth: 2,
        borderColor: '#888',
    },
    wagon: {
        width: WAGON_WIDTH,
        height: LANE_HEIGHT * 0.75,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: '#5C3010',
        position: 'relative',
        marginRight: WAGON_GAP,
    },
    wagonWindow: {
        position: 'absolute',
        top: 5,
        alignSelf: 'center',
        width: WAGON_WIDTH * 0.5,
        height: LANE_HEIGHT * 0.35,
        backgroundColor: '#AEE0F0',
        borderRadius: 2,
        borderWidth: 1,
        borderColor: '#7BB0C0',
    },
    wagonWheel: {
        position: 'absolute',
        bottom: -4,
        width: 10,
        height: 10,
        backgroundColor: '#444',
        borderRadius: 5,
        borderWidth: 2,
        borderColor: '#777',
    },
});
