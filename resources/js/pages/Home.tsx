import { Head, usePage } from '@inertiajs/react';

interface SharedProps {
    name: string;
    [key: string]: unknown;
}

export default function Home() {
    const { name } = usePage<SharedProps>().props;

    return (
        <>
            <Head title="Home" />

            <div className="flex min-h-screen flex-col bg-white text-zinc-900">
                <header className="border-b border-zinc-200">
                    <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
                        <span className="text-lg font-semibold">{name}</span>
                    </div>
                </header>

                <main className="mx-auto flex w-full max-w-5xl grow flex-col justify-center gap-4 px-6 py-16">
                    <h1 className="text-4xl font-semibold tracking-tight">Bem-vindo</h1>
                    <p className="max-w-xl text-zinc-600">
                        Esta é a nova página inicial do projeto, construída com Inertia, React e Tailwind.
                    </p>
                </main>

                <footer className="border-t border-zinc-200">
                    <div className="mx-auto max-w-5xl px-6 py-4 text-sm text-zinc-500">
                        © {new Date().getFullYear()} {name}
                    </div>
                </footer>
            </div>
        </>
    );
}
