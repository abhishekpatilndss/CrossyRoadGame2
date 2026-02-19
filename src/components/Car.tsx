import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { TILE_SIZE } from '../constants/game';

type Props = {
  laneIndex: number;
  direction: 'LEFT' | 'RIGHT';
  speed?: number;
};

export const Car: React.FC<Props> = ({
  laneIndex,
  direction,
  speed = 4000,
}) => {
  const translateX = useSharedValue(
    direction === 'RIGHT' ? -TILE_SIZE * 2 : TILE_SIZE * 10
  );

  useEffect(() => {
    const toValue =
      direction === 'RIGHT' ? TILE_SIZE * 10 : -TILE_SIZE * 2;

    translateX.value = withRepeat(
      withTiming(toValue, { duration: speed }),
      -1,
      false
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.car,
        {
          top: laneIndex * TILE_SIZE,
        },
        animatedStyle,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  car: {
    position: 'absolute',
    width: TILE_SIZE * 1.2,
    height: TILE_SIZE * 0.8,
    backgroundColor: 'red',
    borderRadius: 8,
  },
});
