import { TILE_SIZE, ISO_SCALE_X, ISO_SCALE_Y, SCREEN_WIDTH } from '../constants/game';

interface Point {
    x: number;
    y: number;
}

// Added scrollY to shift the world
export const gridToScreen = (gridX: number, gridY: number, scrollY: number = 0): Point => {

    // As player moves UP (positive Y), we want the world to move DOWN (positive Screen Y) to keep player centered?
    // Actually, if player Y increases, their screen Y increases in isometric?
    // Let's check: y = (x + y) * k. As y increases, screen y increases (goes down).
    // So if player moves forward (up), they move DOWN the screen??
    // Wait. Isometric usually: Top-Left is 0,0?
    // If we want "Forward" to be UP-RIGHT or UP-LEFT.
    // Standard Voxel moving "North":
    // If x+y increases, we go down.
    // We want the player to move "into" the screen (Up).
    // So we need to invert something or just move the camera.

    // Let's stick to the formula:
    // x = (x - y) ...
    // y = (x + y) ...

    // If ScrollY represents the "Camera Position" in grid units?
    // effectively subtracting from gridY?

    // Let's pass pixel offset directly for smooth animation

    const tileWidth = TILE_SIZE * ISO_SCALE_X;
    const tileHeight = TILE_SIZE * ISO_SCALE_Y;

    // Relative grid position
    const x = (gridX - gridY) * tileWidth;
    const y = (gridX + gridY) * tileHeight;

    // Apply scroll offset (moving world down as player moves up)
    // We want the player to stay roughly at the same screen Y, so we subtract their Y component?

    return {
        x: x + SCREEN_WIDTH / 2, // Center horizontally
        y: y - scrollY + 400 // Initial vertical offset + scroll
        // Note: 400 is arbitrary start point
    };
};
