import { create } from 'zustand';
import { GRID_WIDTH } from '../constants/game';
import { LaneData, generateNewLane, resetMapGenerator } from '../utils/mapGeneration';

type Position = {
    x: number;
    y: number;
};

type GameStatus = 'IDLE' | 'PLAYING' | 'GAME_OVER';

interface GameState {
    playerPos: Position;
    playerOffsetX: number; // For log-riding
    ridingLogId: string | null;
    score: number;
    status: GameStatus;
    deathCause: string | null;
    playerDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

    mapLanes: LaneData[];
    cameraScrollY: number; // For auto-scrolling progress
    lastMoveTimestamp: number; // For input locking

    // Actions
    startGame: () => void;
    movePlayer: (direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => void;
    setPlayerOffsetX: (offset: number) => void;
    setRidingLogId: (id: string | null) => void;
    tick: () => void;
    handleTap: () => void;
    resetGame: () => void;
    setGameOver: (cause?: string) => void;
}

export const useGameStore = create<GameState>((set) => ({
    playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 },
    playerOffsetX: 0,
    ridingLogId: null,
    score: 0,
    status: 'IDLE',
    deathCause: null,

    mapLanes: (() => {
        resetMapGenerator();
        // Start with 40 lanes (-5 → 34) so the world feels deep from the first second
        return Array.from({ length: 40 }, (_, i) => generateNewLane(i - 5));
    })(),
    cameraScrollY: 0,
    playerDir: 'UP',
    lastMoveTimestamp: 0,


    startGame: () => {
        resetMapGenerator();
        set({
            status: 'PLAYING',
            deathCause: null,
            score: 0,
            playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 },
            playerOffsetX: 0,
            cameraScrollY: 0,
            playerDir: 'UP',
            lastMoveTimestamp: Date.now(),
            mapLanes: Array.from({ length: 40 }, (_, i) => generateNewLane(i - 5))
        });
    },

    movePlayer: (direction) => set((state) => {
        if (state.status !== 'PLAYING') return state;

        // Input Lock: 80% of 150ms hop = 120ms lockout
        const now = Date.now();
        if (now - state.lastMoveTimestamp < 120) {
            return state;
        }

        // Reset offset when moving manually
        const { x, y } = state.playerPos;
        let newX = x;
        let newY = y;
        let newOffsetX = 0;
        let newRidingLogId = null;
        let newDir = direction;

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

        // Block movement if there is a static obstacle
        const targetLane = state.mapLanes.find(l => l.index === newY);
        if (targetLane && targetLane.objects) {
            const hasObstacle = targetLane.objects.some(obj => obj.gridX === newX);
            if (hasObstacle) {
                // Return existing state without moving the player
                return state;
            }
        }

        // Determine score update
        const newScore = Math.max(state.score, newY);

        let newMapLanes = [...state.mapLanes];

        // Infinite map generation: keep a 25-lane lookahead buffer, add 15 at a time
        const maxLaneIndex = newMapLanes[newMapLanes.length - 1].index;
        if (maxLaneIndex - newY < 25) {
            for (let i = 1; i <= 15; i++) {
                newMapLanes.push(generateNewLane(maxLaneIndex + i));
            }
        }

        // Garbage collection: keep 20 lanes behind the player (well past the visible area)
        while (newMapLanes.length > 1 && newY - newMapLanes[0].index > 20) {
            newMapLanes.shift();
        }

        const lanesChanged = (newMapLanes.length !== state.mapLanes.length) || (newMapLanes[0] !== state.mapLanes[0]);

        return {
            playerPos: { x: newX, y: newY },
            playerOffsetX: newOffsetX,
            ridingLogId: newRidingLogId,
            score: newScore,
            mapLanes: lanesChanged ? newMapLanes : state.mapLanes,
            playerDir: newDir,
            lastMoveTimestamp: now,
        };
    }),

    handleTap: () => set((state) => {
        if (state.status === 'IDLE') {
            state.startGame();
            return state;
        }
        if (state.status === 'PLAYING') {
            state.movePlayer('UP');
        }
        return state;
    }),

    tick: () => set((state) => {
        if (state.status !== 'PLAYING') return state;

        const scrollAmount = 0.01;
        const nextScroll = state.cameraScrollY + scrollAmount;

        // Game over if player falls too far behind camera
        if (state.playerPos.y < nextScroll - 4) {
            return { ...state, status: 'GAME_OVER' };
        }

        // Also generate lanes proactively based on camera scroll position
        // (player might not be moving but camera still auto-advances)
        let newMapLanes = state.mapLanes;
        const maxLaneIndex = newMapLanes[newMapLanes.length - 1].index;
        const cameraFront = Math.ceil(nextScroll) + 25;
        if (maxLaneIndex < cameraFront) {
            newMapLanes = [...newMapLanes];
            for (let i = 1; i <= 15; i++) {
                newMapLanes.push(generateNewLane(maxLaneIndex + i));
            }
            return { cameraScrollY: nextScroll, mapLanes: newMapLanes };
        }

        return { cameraScrollY: nextScroll };
    }),

    setPlayerOffsetX: (offset) => set({ playerOffsetX: offset }),
    setRidingLogId: (id: string | null) => set({ ridingLogId: id }),

    resetGame: () => set(() => {
        resetMapGenerator();
        return {
            playerPos: { x: Math.floor(GRID_WIDTH / 2), y: 0 },
            playerOffsetX: 0,
            ridingLogId: null,
            score: 0,
            status: 'IDLE',
            deathCause: null,
            cameraScrollY: 0,
            playerDir: 'UP' as const,
            lastMoveTimestamp: 0,
            mapLanes: Array.from({ length: 40 }, (_, i) => generateNewLane(i - 5))
        };
    }),

    setGameOver: (cause?: string) => set({ status: 'GAME_OVER', deathCause: cause || null }),
}));
