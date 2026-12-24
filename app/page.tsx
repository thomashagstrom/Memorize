import GameShell from '@/components/GameShell';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-2 sm:gap-6 sm:p-8">
      <h1 className="text-3xl font-bold">Grid Flash</h1>
      <GameShell />
    </main>
  );
}
