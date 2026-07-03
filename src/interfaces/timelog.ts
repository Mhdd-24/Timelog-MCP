export interface LogTimeUser {
  userId: string;
  userName: string;
  userEmail: string;
}

export interface LogTimeRequest {
  workItemId: number;
  minutes: number;
  timeTypeDescription: string;
  comment?: string | null;
  date: string;
  projectId: string;
  users: LogTimeUser[];
  userMakingChange: string;
}

export interface LogTimeResponse {
  logsCreated: string[];
}

export interface TimeType {
  timeTypeId: string;
  description: string;
  disabled: boolean;
}

export interface PostTimelogResult {
  status: number;
  body: string;
  url: string;
  data?: LogTimeResponse;
}

export type LogTimePayload = Omit<LogTimeRequest, 'users' | 'userMakingChange'>;