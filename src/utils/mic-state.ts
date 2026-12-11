import { useEffect, useState } from 'react';

type Listener = (busy: boolean) => void;

let busy = false;
const listeners = new Set<Listener>();

export const micState = {
    get busy() {
        return busy;
    },
    set(value: boolean) {
        if (busy === value) return;
        busy = value;
        listeners.forEach((l) => l(value));
    },
    subscribe(listener: Listener) {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
};

export function useMicBusy() {
    const [value, setValue] = useState(micState.busy);
    useEffect(() => micState.subscribe(setValue), []);
    return value;
}