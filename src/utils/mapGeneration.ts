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
        // Switch type: Grass can transition to Road, River, or Rail
        if (currentStripeType === 'grass') {
            const roll = Math.random();
            if (roll < 0.4) currentStripeType = 'road';
            else if (roll < 0.75) currentStripeType = 'river';
            else currentStripeType = 'rail'; // 25% chance of railway
        } else {
            // Road, River, and Rail always transition back to Grass for safety/padding
            currentStripeType = 'grass';
        }

        // Rail lanes are single-lane (1 track), others 2-4 lanes wide
        stripeRemaining = currentStripeType === 'rail'
            ? 1
            : Math.floor(Math.random() * 3) + 2;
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
    } else if (type === 'road' || type === 'river' || type === 'rail') {
        // Roads, Rivers and Rails need movement data
        direction = Math.random() > 0.5 ? 'LEFT' : 'RIGHT';
        if (type === 'road') {
            speed = Math.floor(Math.random() * 4000) + 5000;
        } else if (type === 'river') {
            speed = Math.floor(Math.random() * 5000) + 6000;
        } else {
            // Rail: fast train, 1500ms to 3000ms per pass
            speed = Math.floor(Math.random() * 1500) + 2500;
        }
    }

    return { id: `lane-${index}`, type, index, objects, speed, direction };
};


