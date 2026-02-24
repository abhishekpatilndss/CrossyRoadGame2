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
  posX: SharedValue<number>;
  posY: SharedValue<number>;
  id?: string;
  color?: string;
};

export const Car: React.FC<Props> = ({
  id,
  laneIndex,
  direction,
  speed = 6000,
  delay = 0,
  status,
  posX,
  posY,
  color = '#ff4d4d',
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
      px: posX.value,
      py: posY.value,
    }),
    (cur) => {
      const { tx: currentX, px: currentPlayerX, py: currentPlayerY } = cur;
      // OPTIMIZATION: Early return if player is not in this lane
      if (status !== 'PLAYING' || laneIndex !== currentPlayerY) return;

      // Player's visual center X based on grid coordinates
      const playerPixelX = currentPlayerX * TILE_SIZE;

      // Increased sensitivity: Trigger Game Over as soon as car and player visual boxes touch
      // Adjusted threshold for wider car (TILE_SIZE * 1.15)
      if (Math.abs(currentX - playerPixelX) < TILE_SIZE * 1.15) {
        runOnJS(setGameOver)('car');
      }
    },
    [posX, posY, id, status, laneIndex, setGameOver]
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
          bottom: LANE_HEIGHT * 0.1, // Adjusted for larger size
          zIndex: 10,
          backgroundColor: color,
          borderColor: color === '#ff4d4d' ? '#cc0000' : 'rgba(0,0,0,0.2)', // Use darker border
        },
        animatedStyle,
      ]}
    >
      {/* Windshield */}
      <View style={[styles.window, isRight ? { right: 8 } : { left: 8 }]} />

      {/* Wheels */}
      <View style={[styles.wheel, { top: -6, left: 10 }]} />
      <View style={[styles.wheel, { top: -6, right: 10 }]} />
      <View style={[styles.wheel, { bottom: -6, left: 10 }]} />
      <View style={[styles.wheel, { bottom: -6, right: 10 }]} />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  car: {
    position: 'absolute',
    width: TILE_SIZE * 1.6,
    height: LANE_HEIGHT * 0.85,
    borderRadius: 8,
    borderWidth: 2,
  },
  window: {
    position: 'absolute',
    top: 6,
    width: 14,
    height: LANE_HEIGHT * 0.85 - 12,
    backgroundColor: '#87CEEB',
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#5B92E5',
  },
  wheel: {
    position: 'absolute',
    width: 12,
    height: 6,
    backgroundColor: '#333',
    borderRadius: 3,
  }
});
