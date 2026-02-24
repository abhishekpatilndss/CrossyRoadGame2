import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SharedValue } from 'react-native-reanimated';
import { LaneObject } from '../utils/mapGeneration';
// Note: projection.ts madhun gridToScreen yet ahe
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE, GRID_WIDTH, LANE_HEIGHT } from '../constants/game';
import { useAnimatedReaction, withTiming, Easing, runOnJS } from 'react-native-reanimated';
import { Car } from './Car';
import { Log } from './Log';
import { useGameStore } from '../store/gameStore';

// 1. Static Object Component (Trees/Rocks/Bushes sathi)
const VoxelObject = ({ type, x }: { type: 'tree' | 'rock' | 'bush'; x: number }) => {
    const isTree = type === 'tree';
    const isBush = type === 'bush';
    return (
        <View style={[
            styles.objectBase,
            {
                left: x + TILE_SIZE * 0.1,
                bottom: TILE_SIZE * 0.15, // Sit cleanly on the curb
                backgroundColor: isTree ? '#2D5A27' : isBush ? '#3E8E34' : '#707070'
            }
        ]}>
            {/* Top face to make it look 3D (brighter) */}
            <View style={[styles.objectTop, { backgroundColor: isTree ? '#3FA531' : isBush ? '#55C246' : '#909090' }]} />
            {/* Tree Trunk */}
            {isTree && <View style={styles.treeTrunk} />}
        </View>
    );
};

interface LaneProps {
    type: 'grass' | 'road' | 'river' | 'rail';
    index: number;
    objects?: LaneObject[];
    speed?: number;
    direction?: 'LEFT' | 'RIGHT';
    status: 'IDLE' | 'PLAYING' | 'GAME_OVER';
    posX: SharedValue<number>;
    posY: SharedValue<number>;
    playerOffsetX: SharedValue<number>;
    sharedRidingId: SharedValue<string | null>;
    playerJumping: SharedValue<number>;
    safeGracePeriod: SharedValue<number>;
    hasRoadAbove?: boolean;
}

export const Lane = React.memo(({ type, index, objects, speed, direction, status, posX, posY, playerOffsetX, sharedRidingId, playerJumping, safeGracePeriod, hasRoadAbove }: LaneProps) => {
    const setRidingLogId = useGameStore((state) => state.setRidingLogId);

    // 1. Land-based Centering: If we land on grass/road/rail, reset the offset
    useAnimatedReaction(
        () => ({
            py: posY.value,
            pj: playerJumping.value,
            st: status,
        }),
        (cur, prev) => {
            if (cur.st !== 'PLAYING') return;

            // If player is on THIS lane and it's NOT a river
            if (cur.py === index && type !== 'river' && cur.pj === 0) {
                if (Math.abs(playerOffsetX.value) > 1) {
                    // Force detach from any logs and center up
                    sharedRidingId.value = null;
                    runOnJS(setRidingLogId)(null);

                    playerOffsetX.value = withTiming(0, {
                        duration: 150,
                        easing: Easing.out(Easing.quad)
                    });
                }
            }
        },
        [index, type, status, playerOffsetX, sharedRidingId]
    );

    const pos = gridToScreen(0, index);

    const getBackgroundColor = () => {
        switch (type) {
            case 'grass': return '#A0E880'; // Bright Voxel grass
            case 'road': return '#404040'; // Asphalt
            case 'river': return '#4682B4';
            default: return '#A0E880';
        }
    };

    const getCurbColor = () => {
        switch (type) {
            case 'grass': return '#80C860'; // Voxel grass side-depth
            case 'road': return '#252525'; // Pavement depth
            case 'river': return '#306090';
            default: return '#80C860';
        }
    };

    // 3. Objects Render Logic 
    const laneObjects = objects?.map((obj) => {
        const objPos = gridToScreen(obj.gridX, 0); // Local X relative to lane
        return (
            <VoxelObject
                key={obj.id}
                type={obj.type}
                x={objPos.x}
            />
        );
    });

    // 4. Render Cars
    const renderCars = () => {
        if (type !== 'road') return null;
        const dir = direction || 'RIGHT';

        // Crossy Road style palette
        const CAR_COLORS = ['#ff4d4d', '#4d79ff', '#ffcc4d', '#4dff88', '#cc4dff', '#ff944d'];
        const carColor = CAR_COLORS[index % CAR_COLORS.length];

        // Slightly slower traffic for a better feel: 3s to 6s range
        const spd = speed || 5000;

        return (
            <>
                <Car
                    key={`car-${index}-1`}
                    id={`car-${index}-1`}
                    laneIndex={index}
                    direction={dir}
                    speed={spd}
                    delay={0}
                    status={status}
                    posX={posX}
                    posY={posY}
                    color={carColor}
                />
                <Car
                    key={`car-${index}-2`}
                    id={`car-${index}-2`}
                    laneIndex={index}
                    direction={dir}
                    speed={spd}
                    delay={spd * 0.45}
                    status={status}
                    posX={posX}
                    posY={posY}
                    color={carColor}
                />
            </>
        );
    };

    // 5. Render Logs and Lilypads
    const renderLogs = () => {
        if (type !== 'river') return null;
        const dir = direction || 'RIGHT';
        const spd = speed || 6000;

        // Determine if this lane has logs or lilypads (50/50 chance per lane)
        const isLilypadLane = (index % 3 === 0); // Every 3rd river lane is lilypads

        return (
            <>
                <Log
                    key={`log-${index}-1`}
                    id={`obj-${index}-1`}
                    type={isLilypadLane ? 'lilypad' : 'log'}
                    laneIndex={index}
                    direction={dir}
                    speed={spd}
                    delay={0}
                    status={status}
                    posX={posX}
                    posY={posY}
                    playerOffsetX={playerOffsetX}
                    sharedRidingId={sharedRidingId}
                    playerJumping={playerJumping}
                    safeGracePeriod={safeGracePeriod}
                />
                <Log
                    key={`log-${index}-2`}
                    id={`obj-${index}-2`}
                    type={isLilypadLane ? 'lilypad' : 'log'}
                    laneIndex={index}
                    direction={dir}
                    speed={spd}
                    delay={spd * 0.5}
                    status={status}
                    posX={posX}
                    posY={posY}
                    playerOffsetX={playerOffsetX}
                    sharedRidingId={sharedRidingId}
                    playerJumping={playerJumping}
                    safeGracePeriod={safeGracePeriod}
                />
                {isLilypadLane && (
                    <Log
                        key={`log-${index}-3`}
                        id={`obj-${index}-3`}
                        type="lilypad"
                        laneIndex={index}
                        direction={dir}
                        speed={spd}
                        delay={spd * 0.25}
                        status={status}
                        posX={posX}
                        posY={posY}
                        playerOffsetX={playerOffsetX}
                        sharedRidingId={sharedRidingId}
                        playerJumping={playerJumping}
                        safeGracePeriod={safeGracePeriod}
                    />
                )}
            </>
        );
    };

    // 6. River Ripples Visual Detail
    const renderRiverRipples = () => {
        if (type !== 'river') return null;
        return (
            <View style={styles.rippleContainer}>
                {Array.from({ length: 15 }).map((_, i) => (
                    <View key={`rip-${i}`} style={styles.ripple} />
                ))}
            </View>
        );
    };

    // Render road lane divider (only if the lane above is also a road)
    const renderLaneDivider = () => {
        if (type !== 'road' || !hasRoadAbove) return null;
        return (
            <View style={styles.roadMarkingsContainer}>
                {Array.from({ length: 40 }).map((_, i) => (
                    <View key={`mark-${i}`} style={styles.roadMarking} />
                ))}
            </View>
        );
    };

    return (
        <View style={[styles.laneContainer, { zIndex: (1000 - index) * 10, top: pos.y }]}>
            {/* The infinite Voxel strip with a 3D curb */}
            <View style={[
                styles.strip,
                {
                    backgroundColor: getBackgroundColor(),
                    borderBottomColor: getCurbColor(),
                }
            ]} />
            {renderLaneDivider()}
            {renderRiverRipples()}
            {laneObjects}
            {renderCars()}
            {renderLogs()}
        </View>
    );
});

const styles = StyleSheet.create({
    laneContainer: {
        position: 'absolute',
        left: 0,
        width: '100%',
        height: LANE_HEIGHT,
    },
    strip: {
        position: 'absolute',
        top: 0,
        left: -1500, // Extend massively off-screen
        width: 4000,
        height: '100%',
        borderBottomWidth: TILE_SIZE * 0.15, // Creates the 3D depth block feel!
    },
    objectBase: {
        position: 'absolute',
        width: TILE_SIZE * 0.8,
        height: LANE_HEIGHT * 0.8,
        zIndex: 5,
        borderRadius: 3,
    },
    objectTop: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: TILE_SIZE * 0.45,
        borderTopLeftRadius: 3,
        borderTopRightRadius: 3,
    },
    treeTrunk: {
        position: 'absolute',
        bottom: 0,
        left: '35%',
        width: '30%',
        height: '40%',
        backgroundColor: '#5C4033',
        borderRadius: 2,
    },
    roadMarkingsContainer: {
        position: 'absolute',
        top: -2, // Exactly on the seam between lanes
        left: -1500,
        width: 4000,
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        zIndex: 20, // Sit on top of the curb/strip
    },
    roadMarking: {
        width: TILE_SIZE * 0.3,
        height: 3,
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        borderRadius: 1,
    },
    rippleContainer: {
        position: 'absolute',
        top: 0,
        left: -1000,
        width: 3000,
        height: '100%',
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
    },
    ripple: {
        width: TILE_SIZE * 0.8,
        height: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 1,
    }
});