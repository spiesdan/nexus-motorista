import React from 'react';

export type IconName =
    | 'home'
    | 'route'
    | 'orders'
    | 'account'
    | 'back'
    | 'chevron'
    | 'pin'
    | 'map'
    | 'camera'
    | 'check'
    | 'sync'
    | 'settings'
    | 'help'
    | 'info'
    | 'exit'
    | 'warning'
    | 'close'
    | 'lock'
    | 'phone'
    | 'external'
    | 'refresh';

const PATHS: Record<IconName, string[]> = {
    home: ['M3 11l9-7 9 7', 'M5 10v10h5v-6h4v6h5V10'],
    route: ['M6 19a2 2 0 100-4 2 2 0 000 4z', 'M18 9a2 2 0 100-4 2 2 0 000 4z', 'M8 17h6a4 4 0 000-8H10a4 4 0 010-8h4'],
    orders: ['M7 3h10a1 1 0 011 1v16l-3-2-3 2-3-2-3 2V4a1 1 0 011-1z', 'M9 8h6', 'M9 12h6'],
    account: ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4 21a8 8 0 0116 0'],
    back: ['M15 5l-7 7 7 7'],
    chevron: ['M9 6l6 6-6 6'],
    pin: ['M12 21s7-5.6 7-11a7 7 0 10-14 0c0 5.4 7 11 7 11z', 'M12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z'],
    map: ['M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z', 'M9 3v15', 'M15 6v15'],
    camera: ['M4 8h3l2-3h6l2 3h3v12H4V8z', 'M12 17a4 4 0 100-8 4 4 0 000 8z'],
    check: ['M4 12l5 5L20 6'],
    sync: ['M20 11a8 8 0 10-2 6', 'M20 4v7h-7'],
    settings: ['M12 15a3 3 0 100-6 3 3 0 000 6z', 'M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.5-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.5 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.5 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.5 2.4-1a7 7 0 002 1.2L10 21h4l.5-2.6a7 7 0 002-1.2l2.4 1 2-3.5-2-1.5c.1-.4.1-.8.1-1.2z'],
    help: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M9.5 9a2.5 2.5 0 115 0c0 2-2.5 2.2-2.5 4', 'M12 17h.01'],
    info: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 11v6', 'M12 7h.01'],
    exit: ['M10 4H5v16h5', 'M14 8l4 4-4 4', 'M18 12H9'],
    warning: ['M12 3l10 18H2L12 3z', 'M12 10v5', 'M12 18h.01'],
    close: ['M6 6l12 12M18 6L6 18'],
    lock: ['M6 11h12v10H6V11z', 'M8 11V8a4 4 0 018 0v3'],
    phone: ['M6 3h4l2 5-2.5 1.5a12 12 0 005 5L16 12l5 2v4a2 2 0 01-2 2A16 16 0 014 5a2 2 0 012-2z'],
    external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v6H4V6h6'],
    refresh: ['M20 11a8 8 0 10-2.3 7.1', 'M20 4v7h-7'],
};

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
    return (
        <svg className={className ? `nx-icon ${className}` : 'nx-icon'} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {PATHS[name].map((d, i) => (
                <path key={i} d={d} />
            ))}
        </svg>
    );
}

export function BrandMark({ size = 36 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
            <rect width="64" height="64" rx="14" fill="#0B1017" />
            <path d="M17 47V17h7.2l15.6 19.2V17H47v30h-7.1L24.2 27.8V47H17Z" fill="#F6F7F9" />
            <circle cx="47" cy="17" r="4" fill="var(--nx-primary, #3D7BFA)" />
        </svg>
    );
}

export default Icon;
