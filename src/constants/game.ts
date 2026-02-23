import { Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

export const SCREEN_WIDTH = width;
export const SCREEN_HEIGHT = height;

export const TILE_SIZE = 40;
export const GRID_WIDTH = 9; // Number of tiles horizontally
export const GRID_HEIGHT = 15; // Number of tiles vertically (visible)

// Isometric projection constants
export const ISO_SCALE_X = 1;
export const ISO_SCALE_Y = 0.5;

export const LANE_HEIGHT = TILE_SIZE * 1.0; // Increased visual depth for Crossy Road feel
