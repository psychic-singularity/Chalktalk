"use client";

import { useState } from "react";
import { createBoardStore } from "./store";
import { Whiteboard } from "./whiteboard";

export function ClassroomBoard() {
  const [store] = useState(createBoardStore);
  return <Whiteboard store={store} />;
}
