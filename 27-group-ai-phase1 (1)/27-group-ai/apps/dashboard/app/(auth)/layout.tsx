export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white">27 Group AI</h1>
          <p className="mt-1 text-brand-200 text-sm">AI Operating System</p>
        </div>
        {children}
      </div>
    </div>
  );
}
