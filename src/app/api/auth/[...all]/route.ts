import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Endpoints do Better Auth (/api/auth/*): login, logout e sessão.
export const { GET, POST } = toNextJsHandler((request: Request) => auth().handler(request));
