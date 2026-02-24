import { GRID_WIDTH } from '../constants/game';

type LaneType = 'grass' | 'road' | 'river' | 'rail';

export interface LaneObject {
    id: string;
    gridX: number;
    type: 'tree' | 'rock' | 'bush';
}

export interface LaneData {
    id: string;
    type: LaneType;
    index: number;
    objects?: LaneObject[]; // Grass lane sathi objects
    speed?: number;         // Road lane duration (ms)
    direction?: 'LEFT' | 'RIGHT';
}

// Fixed map for first few lanesS
export const generateInitialMap = (count: number): LaneData[] => {
    const lanes: LaneData[] = [];

    for (let i = 0; i < count; i++) {
        let type: LaneType = 'grass';
        // Base grass for the first few lanes to give player a safe start
        lanes.push({
            id: `lane-${i}`,
            type,
            index: i
        });
    }

    return lanes;
};

// Generate a new lane dynamically
// mapGeneration.ts madhe badal kara


// Store state for grouped lane generation
let currentStripeType: LaneType = 'grass';
let stripeRemaining = 5;

export const resetMapGenerator = () => {
    currentStripeType = 'grass';
    stripeRemaining = 3; // First 10 lanes should be grass for a safe start
};

export const generateNewLane = (index: number): LaneData => {
    // Force grass for the very beginning (first 10 lanes)
    if (index < 10) {
        currentStripeType = 'grass';
        stripeRemaining = 10 - index;
    }

    // Determine type based on stripe logic
    if (stripeRemaining <= 0) {
        // Switch type: Grass can transition to Road or River
        if (currentStripeType === 'grass') {
            currentStripeType = Math.random() > 0.5 ? 'road' : 'river';
        } else {
            // Road and River always transition back to Grass for safety/padding
            currentStripeType = 'grass';
        }

        // Generate a random width for the new stripe (2 to 4 lanes wide)
        stripeRemaining = Math.floor(Math.random() * 3) + 2;
    }

    stripeRemaining--;
    const type = currentStripeType;

    let speed: number | undefined;
    let direction: 'LEFT' | 'RIGHT' | undefined;
    let objects: LaneObject[] = [];

    if (type === 'grass') {
        const objectCount = Math.floor(Math.random() * 4); // 0 to 3 objects
        const usedX = new Set();

        // Add solid visual boundary layer of trees outside the playable grid
        objects.push({ id: `obj-${index}-bound-left`, gridX: -1, type: 'tree' });
        objects.push({ id: `obj-${index}-bound-right`, gridX: GRID_WIDTH, type: 'tree' });

        for (let i = 0; i < objectCount; i++) {
            let gridX = Math.floor(Math.random() * GRID_WIDTH);
            if (index < 3 && gridX === Math.floor(GRID_WIDTH / 2)) continue;

            if (!usedX.has(gridX)) {
                objects.push({
                    id: `obj-${index}-${gridX}`,
                    gridX,
                    type: Math.random() > 0.4 ? 'tree' : 'rock'
                });
                usedX.add(gridX);
            }
        }
    } else if (type === 'road' || type === 'river') {
        // Roads and Rivers need movement data
        direction = Math.random() > 0.5 ? 'LEFT' : 'RIGHT';
        // Increase duration for slower movement
        // Road: 5s to 9s, River: 6s to 11s
        const baseSpeed = type === 'road' ? 5000 : 6000;
        const variance = type === 'road' ? 4000 : 5000;
        speed = Math.floor(Math.random() * variance) + baseSpeed;
    }

    return { id: `lane-${index}`, type, index, objects, speed, direction };
};


