import { useEffect, useState } from 'react';

type ToastListener = (message: string | null) => void;

let current: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<ToastListener>();

function emit() {
    listeners.forEach((l) => l(current));
}

export function showVoiceToast(message: string, durationMs = 4500) {
    current = message;
    emit();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
        current = null;
        emit();
    }, durationMs);
}

export function useVoiceToast() {
    const [message, setMessage] = useState<string | null>(current);
    useEffect(() => {
        listeners.add(setMessage);
        return () => {
            listeners.delete(setMessage);
        };
    }, []);
    return message;
}