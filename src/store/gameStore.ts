    import { create } from 'zustand';
import { GRID_WIDTH } from '../constants/game';
import { LaneData } from '../utils/mapGeneration';

type Position = {
    x: number;
    y: number;
};

type GameStatus = 'IDLE' | 'PLAYING' | 'GAME_OVER';

interface GameState {
    playerPos: Position;
    score: number;
    status: GameStatus;

     mapLanes: LaneData[]; 

    // Actions
    startGame: () => void;
    movePlayer: (direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => void;
    resetGame: () => void;
    setGameOver: () => void;
}

export const useGameStore = create<GameState>((set) => ({
    playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 }, // Start in middle of bottom row (y=0 is start)
    score: 0,
    status: 'IDLE',

    mapLanes: Array.from({ length: 20 }, (_, i) => ({
    id: `lane-${i}`,
    type: i % 2 === 0 ? 'grass' : 'road',
    index: i,
})),


    startGame: () => set({ status: 'PLAYING', score: 0, playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 } }),

    movePlayer: (direction) => set((state) => {
        if (state.status !== 'PLAYING') return state;

        const { x, y } = state.playerPos;
        let newX = x;
        let newY = y;

        switch (direction) {
            case 'UP':
                newY += 1;
                break;
            case 'DOWN':
                if (y > 0) newY -= 1; // Optional limited backward movement
                break;
            case 'LEFT':
                if (x > 0) newX -= 1;
                break;
            case 'RIGHT':
                if (x < GRID_WIDTH - 1) newX += 1;
                break;
        }

        // Determine score update (only forward movement increases score essentially, or max Y reached)
        // For now, simple score = max Y
        const newScore = Math.max(state.score, newY);

        return {
            playerPos: { x: newX, y: newY },
            score: newScore,
        };
    }),

    resetGame: () => set({
        playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 },
        score: 0,
        status: 'IDLE'
    }),

    setGameOver: () => set({ status: 'GAME_OVER' }),
}));
