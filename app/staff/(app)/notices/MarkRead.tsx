"use client";
import { useEffect } from "react";
import { readNotices } from "../../actions";

/** Once the list has been open for a moment, the dot on the bell goes away. "New" stays until the page is opened again. */
export default function MarkRead() {
  useEffect(() => () => { readNotices().catch(() => {}); }, []);
  return null;
}
