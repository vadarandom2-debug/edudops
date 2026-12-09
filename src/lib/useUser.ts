"use client";

import { useEffect, useState } from "react";
import { getUser, onUserChange, type User } from "@/lib/auth";

export function useUser(): User | null {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const sync = () => setUser(getUser());
    sync();
    return onUserChange(sync);
  }, []);
  return user;
}
