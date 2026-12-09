import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GlobalError } from './components/GlobalError';
import { ChattingViewStateProvider } from './context/ChattingViewStateContext';
import { GlobalErrorProvider, useGlobalError } from './context/GlobalErrorContext';
import { TestingViewStateProvider } from './context/TestingViewStateContext';
import { ToolingPrefsProvider } from './context/ToolingPrefsContext';
import { ToolingViewStateProvider } from './context/ToolingViewStateContext';
import { ChattingView } from './views/ChattingView';
import { TestingView } from './views/TestingView';
import { ToolingView } from './views/ToolingView';

function AppContent() {
  const isTesting = useLocation().pathname.startsWith('/testing');
  const { error, errorKey } = useGlobalError();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
      isActive
        ? 'border-blue-500 text-blue-600'
        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
    }`;

  return (
    <div className={`min-h-screen bg-gray-50 ${isTesting ? 'overflow-x-clip' : ''}`}>
      {/* Tab Navigation */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className={`${isTesting ? 'max-w-[1920px]' : 'max-w-7xl'} mx-auto px-4 lg:px-6`}>
          <div className="flex space-x-8">
            <NavLink to="/testing" className={linkClass}>
              Testing
            </NavLink>
            <NavLink to="/tooling" className={linkClass}>
              Tooling
            </NavLink>
            <NavLink to="/chat" className={linkClass}>
              Chat
            </NavLink>
          </div>
        </div>
      </nav>

      {/* Tab Content */}
      <main className={`${isTesting ? 'max-w-[1920px]' : 'max-w-7xl'} mx-auto py-6 px-4 lg:px-6`}>
        <GlobalError error={error} errorKey={errorKey} />
        <Routes>
          <Route path="/tests/*" element={<LegacyTestsRedirect />} />
          <Route path="/testing/*" element={<TestingView />} />
          <Route path="/tooling" element={<ToolingView />} />
          <Route path="/chat" element={<ChattingView />} />
          <Route path="*" element={<Navigate to="/testing" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function LegacyTestsRedirect() {
  const location = useLocation();
  const suffix = location.pathname.replace(/^\/tests/, '');

  let pathname = '/testing';
  if (suffix && suffix !== '/') {
    pathname = `/testing/tests${suffix}`;
  }

  return <Navigate to={{ pathname, search: location.search, hash: location.hash }} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <GlobalErrorProvider>
        <ToolingPrefsProvider>
          <ToolingViewStateProvider>
            <TestingViewStateProvider>
              <ChattingViewStateProvider>
                <AppContent />
              </ChattingViewStateProvider>
            </TestingViewStateProvider>
          </ToolingViewStateProvider>
        </ToolingPrefsProvider>
      </GlobalErrorProvider>
    </BrowserRouter>
  );
}

export default App;
