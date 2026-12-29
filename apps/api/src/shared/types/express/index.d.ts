
declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user: {userId: string , role: "OWNER" | "STAFF" | "RECEPTIONIST"};
   
      validated?: {
        body?: unknown;
        params?: unknown;
        query?: unknown;
      };
    }
    interface Response {
      jsonApi<T>(status: number, data: T): this;
    }
  }
}

export {};
