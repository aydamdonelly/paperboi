"use client";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

let queryClient: QueryClient | null = null;

export function ReactQueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => queryClient ?? new QueryClient());
  React.useEffect(() => { queryClient = client; }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

