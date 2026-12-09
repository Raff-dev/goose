import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { TestSort } from '../utils/testTable';

interface TestingViewState {
  tableSort: TestSort | null;
  setTableSort: (sort: TestSort) => void;
  collapsedModules: Record<string, boolean>;
  toggleModule: (moduleName: string) => void;
  setCollapsedModules: (modules: Record<string, boolean>) => void;
}

const TestingViewStateContext = createContext<TestingViewState | null>(null);

export function TestingViewStateProvider({ children }: { children: ReactNode }) {
  const [tableSort, setTableSort] = useState<TestSort | null>(null);
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});

  const toggleModule = useCallback((moduleName: string) => {
    setCollapsedModules(prev => ({
      ...prev,
      [moduleName]: !(prev[moduleName] ?? false),
    }));
  }, []);

  return (
    <TestingViewStateContext.Provider
      value={{
        tableSort, setTableSort,
        collapsedModules,
        toggleModule,
        setCollapsedModules,
      }}
    >
      {children}
    </TestingViewStateContext.Provider>
  );
}

export function useTestingViewState(): TestingViewState {
  const context = useContext(TestingViewStateContext);
  if (!context) {
    throw new Error('useTestingViewState must be used within a TestingViewStateProvider');
  }
  return context;
}
