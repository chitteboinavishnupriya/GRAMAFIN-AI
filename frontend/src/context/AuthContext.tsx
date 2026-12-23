import React, { createContext, useContext, useState } from 'react';

type User = { user_id: number; username: string; role: string; token: string } | null;

type AuthCtx = {
  user: User;
  loginUser: (u: any) => void;
  logout: () => void;
  selectedBorrowerId: string;
  setSelectedBorrowerId: (id: string) => void;
};

const Ctx = createContext<AuthCtx>({
  user: null, loginUser: () => {}, logout: () => {}, selectedBorrowerId: 'BOR-1001', setSelectedBorrowerId: () => {}
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(() => {
    const raw = localStorage.getItem('gf_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [selectedBorrowerId, setSelectedBorrowerIdState] = useState<string>(() => localStorage.getItem('gf_borrower') || 'BOR-1001');

  const loginUser = (u: any) => { setUser(u); localStorage.setItem('gf_user', JSON.stringify(u)); };
  const logout = () => { setUser(null); localStorage.removeItem('gf_user'); };
  const setSelectedBorrowerId = (id: string) => { setSelectedBorrowerIdState(id); localStorage.setItem('gf_borrower', id); };

  return <Ctx.Provider value={{ user, loginUser, logout, selectedBorrowerId, setSelectedBorrowerId }}>{children}</Ctx.Provider>;
}
export function useAuth() { return useContext(Ctx); }
