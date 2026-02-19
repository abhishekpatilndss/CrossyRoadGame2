import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { gridToScreen } from '../utils/projection';
import { TILE_SIZE, GRID_WIDTH } from '../constants/game';

interface LaneProps {
    type: 'grass' | 'road' | 'river' | 'rail';
    index: number; // Row index in the grid
}

export const Lane = React.memo(({ type, index }: LaneProps) => {
    // Determine color based on type
    const getBackgroundColor = () => {
        switch (type) {
            case 'grass': return '#90EE90'; // Light Green
            case 'road': return '#808080'; // Gray
            case 'river': return '#4682B4'; // Steel Blue
            case 'rail': return '#DEB887'; // Burlywood
            default: return '#90EE90';
        }
    };

    // We render the lane as a series of tiles or a single block strip?
    // For now, let's render a single block strip for performance, 
    // but projected properly it might need to be individual tiles if we want 3D height variation later.
    // Visual simplification: Render one large Rhombus/Rectangle for the row?
    // Isometric row is diagonal on screen.

    // Actually, to keep it simple and grid-based, let's just render it using the projection logic for position.
    // The lane should effectively span the width of the game world.

    // Let's render individual tiles for the lane? Or a big polygon?
    // Individual tiles is easier to reason about for "grid".

    // Optimization: Render just one big view rotated?
    // Let's try rendering tiles for now, can optimize later.

    const tiles = Array.from({ length: GRID_WIDTH }).map((_, colIndex) => {
        // Calculate position for each tile
        const pos = gridToScreen(colIndex, index);

        return (
            <View
                key={`tile-${index}-${colIndex}`}
                style={[
                    styles.tile,
                    {
                        backgroundColor: getBackgroundColor(),
                        left: pos.x,
                        top: pos.y,
                        // Add alternating color for texture
                        opacity: (colIndex + index) % 2 === 0 ? 1 : 0.9
                    }
                ]}
            />
        );
    });

    return (
        <React.Fragment>
            {tiles}
        </React.Fragment>
    );
});

const styles = StyleSheet.create({
    tile: {
        position: 'absolute',
        width: TILE_SIZE + 1, // Slight overlap to prevent gaps
        height: TILE_SIZE + 1,
        // Transformations for simple "top down" grid if we were doing that, 
        // but for isometric usually we just position them. 
        // The "Player" is rotated? No, the world is just viewed at an angle.
        // If we use true 2D isometric art (diamonds), we would use an Image or SVG.
        // For CSS 3D transforms, we'd rotate the parent.

        // Minimalist: Just squares positioned isometrically?
        // If we just position X/Y as calculated, it looks like a scattered grid unless the shape is right.
        // Standard isometric tile is a diamond (rotate 45deg, scale Y by 0.5).
        transform: [
            { scaleY: 0.5 },
            { rotate: '45deg' }
        ]
    }
});
