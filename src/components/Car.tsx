import { StyleSheet, View } from 'react-native';
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE, GRID_WIDTH, LANE_HEIGHT } from '../constants/game';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  useAnimatedReaction,
  runOnJS,
  cancelAnimation,
  SharedValue,
} from 'react-native-reanimated';
import { useGameStore } from '../store/gameStore';
import React, { useEffect } from 'react';


type Props = {
  laneIndex: number;
  direction: 'LEFT' | 'RIGHT';
  speed?: number;
  delay?: number;
  status: 'IDLE' | 'PLAYING' | 'GAME_OVER';
  playerGridX: SharedValue<number>;
  playerGridY: SharedValue<number>;
  id?: string;
};

export const Car: React.FC<Props> = ({
  laneIndex,
  direction,
  speed = 4500,
  delay = 0,
  status,
  playerGridX,
  playerGridY,
}) => {
  const setGameOver = useGameStore((state) => state.setGameOver);

  // Use grid bounds for cars (a bit outside the screen)
  const startGridX = direction === 'RIGHT' ? -5 : GRID_WIDTH + 5;
  const endGridX = direction === 'RIGHT' ? GRID_WIDTH + 5 : -5;

  // Relative X positions within the new Lane coordinate space
  const startX = startGridX * TILE_SIZE;
  const endX = endGridX * TILE_SIZE;

  const translateX = useSharedValue(startX);

  useEffect(() => {
    if (status === 'GAME_OVER') {
      cancelAnimation(translateX);
      return;
    }

    // Force clear cached animations so Hot Reload doesn't trap old coordinates
    cancelAnimation(translateX);
    translateX.value = startX;

    // Add delay by waiting before starting animation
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
      px: playerGridX.value,
      py: playerGridY.value,
    }),
    (current) => {
      // Only check collision if playing and player is physically standing on this car's lane
      if (status === 'PLAYING' && laneIndex === current.py) {
        // Player's visual center X based on grid coordinates
        const playerPixelX = current.px * TILE_SIZE;

        // Increased sensitivity: Trigger Game Over as soon as car and player visual boxes touch
        if (Math.abs(translateX.value - playerPixelX) < TILE_SIZE * 0.82) {
          runOnJS(setGameOver)();
        }
      }
    },
    [status, laneIndex, setGameOver] // No longer depends on playerX/playerY props
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value }
    ],
  }));

  const isRight = direction === 'RIGHT';

  return (
    <Animated.View
      style={[
        styles.car,
        {
          left: 0,
          bottom: LANE_HEIGHT * 0.15, // Sits correctly on the new 3D Voxel curb parent
          zIndex: 10,
        },
        animatedStyle,
      ]}
    >
      {/* Windshield */}
      <View style={[styles.window, isRight ? { right: 8 } : { left: 8 }]} />

      {/* Wheels */}
      <View style={[styles.wheel, { top: -4, left: 4 }]} />
      <View style={[styles.wheel, { top: -4, right: 4 }]} />
      <View style={[styles.wheel, { bottom: -4, left: 4 }]} />
      <View style={[styles.wheel, { bottom: -4, right: 4 }]} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  car: {
    position: 'absolute',
    width: TILE_SIZE * 0.9,
    height: LANE_HEIGHT * 0.6,
    backgroundColor: '#ff4d4d',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#cc0000',
  },
  window: {
    position: 'absolute',
    top: 4,
    width: 10,
    height: LANE_HEIGHT * 0.6 - 12,
    backgroundColor: '#87CEEB',
    borderRadius: 2,
    borderWidth: 1,
    borderColor: '#5B92E5',
  },
  wheel: {
    position: 'absolute',
    width: 10,
    height: 4,
    backgroundColor: '#333',
    borderRadius: 2,
  }
});
