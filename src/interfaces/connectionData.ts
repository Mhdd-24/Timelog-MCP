export interface ResolvedUser {
  userId: string;
  userName: string;
  userEmail: string;
  instanceId: string;
}

export interface ConnectionDataResponse {
  instanceId?: string;
  authenticatedUser?: {
    id?: string;
    providerDisplayName?: string;
    customDisplayName?: string;
    properties?: {
      Account?: { $value?: string };
    };
  };
}