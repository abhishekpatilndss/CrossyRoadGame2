import { TILE_SIZE, ISO_SCALE_X, ISO_SCALE_Y, SCREEN_WIDTH } from '../constants/game';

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
    const tileHeight = TILE_SIZE * 0.8; // Visual depth of a row

    const x = gridX * tileWidth;
    const y = -gridY * tileHeight;

    return {
        x: x,
        y: y
    };
};
