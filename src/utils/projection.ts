import { TILE_SIZE, ISO_SCALE_X, ISO_SCALE_Y, SCREEN_WIDTH, LANE_HEIGHT } from '../constants/game';

interface Point {
    x: number;
    y: number;
}

// Crossy Road natively uses an orthographic perspective from the front (Yaw = 0),
// not a rotated 45 degree diamond view.
// gridX = horizontal screen axis
// gridY = vertical screen axis (depth)
export const gridToScreen = (gridX: number, gridY: number): Point => {
    'worklet';
    const tileWidth = TILE_SIZE;
    const tileHeight = LANE_HEIGHT; // Updated to use the new constant

    const x = gridX * tileWidth;
    const y = -gridY * tileHeight;

    return {
        x: x,
        y: y
    };
};
