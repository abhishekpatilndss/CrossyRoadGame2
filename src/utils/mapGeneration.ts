import { GRID_WIDTH } from '../constants/game';

type LaneType = 'grass' | 'road' | 'river' | 'rail';

export interface LaneData {
    id: string;
    type: LaneType;
    index: number; // Row index
    // Obstacles will be handled separately or added here later
}

// Fixed map for first few lanesS
export const generateInitialMap = (count: number): LaneData[] => {
    const lanes: LaneData[] = [];

    for (let i = 0; i < count; i++) {
        let type: LaneType = 'grass';
        if (i > 3) {
            const rand = Math.random();
            if (rand < 0.4) {
                type = 'road';
            } else {
                type = 'grass';
            }
        }

        lanes.push({
            id: `lane-${i}`,
            type,
            index: i
        });
    }

    return lanes;
};

// Generate a new lane dynamically
export const generateNewLane = (index: number): LaneData => {
    let type: LaneType = 'grass';
    const rand = Math.random();
    if (rand < 0.5) {
        type = 'road';
    } else {
        type = 'grass';
    }

    return {
        id: `lane-${index}`,
        type,
        index
    };
};
