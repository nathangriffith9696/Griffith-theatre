type TvSyncAction =
  | { action: 'tap'; at: number }
  | { action: 'score'; away: number; home: number }
  | { action: 'status' }
  | { action: 'apply'; delay: number }

export type TvSyncRequest = TvSyncAction & { gameId: string }

export type TvSyncResult =
  | { status: 'idle' | 'enter' | 'pending' }
  | { status: 'retry'; message: string }
  | { status: 'suggested'; seconds: number; delay: number; sampleCount: number; feedBehind: boolean; applied?: boolean }
