import { createContext, useContext } from "react";
import type { RoomConnection } from "./connection.js";

export const ConnectionContext = createContext<RoomConnection | null>(null);

/** The current room's connection. Only valid inside RoomScreen. */
export function useConnection(): RoomConnection {
  const connection = useContext(ConnectionContext);
  if (!connection) throw new Error("useConnection must be used inside a room.");
  return connection;
}
