import React, { useEffect, useRef } from 'react';
import { BrandMark, Icon, type IconName } from './Icon';
export { BrandMark };

export function cx(...parts: Array<string | false | null | undefined>): string {
    return parts.filter(Boolean).join(' ');
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    fullWidth?: boolean;
    loading?: boolean;
    icon?: IconName;
    testId?: string;
}

export function Button({ variant = 'primary', fullWidth, loading, icon, children, className, disabled, testId, type = 'button', ...rest }: ButtonProps) {
    return (
        <button
            type={type}
            className={cx('nx-btn', `nx-btn--${variant}`, fullWidth && 'nx-btn--full', className)}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            data-testid={testId}
            {...rest}
        >
            {icon && !loading ? <Icon name={icon} size={18} /> : null}
            {loading ? <span className="nx-spinner" aria-hidden="true" /> : null}
            <span>{children}</span>
        </button>
    );
}

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label: string;
    hint?: string;
    error?: string;
    rightAction?: React.ReactNode;
    testId?: string;
    inputTestId?: string;
}

export function TextField({ label, hint, error, rightAction, id, testId, inputTestId, className, ...rest }: TextFieldProps) {
    const autoId = React.useId();
    const inputId = id ?? autoId;
    const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
    return (
        <div className={cx('nx-field', error && 'nx-field--error', className)} data-testid={testId}>
            <label className="nx-label" htmlFor={inputId}>
                {label}
            </label>
            <div className="nx-field-row">
                <input
                    id={inputId}
                    className="nx-input"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                    data-testid={inputTestId}
                    {...rest}
                />
                {rightAction}
            </div>
            {error ? (
                <p className="nx-field-error" id={`${inputId}-error`} role="alert">
                    {error}
                </p>
            ) : hint ? (
                <p className="nx-field-hint" id={`${inputId}-hint`}>
                    {hint}
                </p>
            ) : null}
        </div>
    );
}

export function Banner({ tone = 'info', children, testId, role }: { tone?: 'info' | 'success' | 'warning' | 'danger'; children: React.ReactNode; testId?: string; role?: 'status' | 'alert' }) {
    return (
        <div className={cx('nx-banner', `nx-banner--${tone}`)} role={role ?? (tone === 'danger' ? 'alert' : 'status')} data-testid={testId}>
            {children}
        </div>
    );
}

export function ScreenHeader({ title, subtitle, onBack, action, testId }: { title: string; subtitle?: string; onBack?: () => void; action?: React.ReactNode; testId?: string }) {
    return (
        <header className="nx-header" data-testid={testId}>
            <div className="nx-header-left">
                {onBack ? (
                    <button type="button" className="nx-icon-btn" onClick={onBack} aria-label="Voltar" data-testid="screen-back">
                        <Icon name="back" />
                    </button>
                ) : null}
                <div className="nx-header-titles">
                    <h1 className="nx-title">{title}</h1>
                    {subtitle ? <p className="nx-subtitle">{subtitle}</p> : null}
                </div>
            </div>
            {action ? <div className="nx-header-action">{action}</div> : null}
        </header>
    );
}

export function Card({ children, className, testId, as: Tag = 'section' }: { children: React.ReactNode; className?: string; testId?: string; as?: 'section' | 'div' | 'article' }) {
    return (
        <Tag className={cx('nx-card', className)} data-testid={testId}>
            {children}
        </Tag>
    );
}

export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger' }) {
    return <span className={cx('nx-pill', `nx-pill--${tone}`)}>{label}</span>;
}

export function EmptyState({ icon = 'info', title, children, action }: { icon?: IconName; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
    return (
        <div className="nx-empty" data-testid="empty-state">
            <div className="nx-empty-icon">
                <Icon name={icon} size={26} />
            </div>
            <h2 className="nx-empty-title">{title}</h2>
            {children ? <div className="nx-empty-body">{children}</div> : null}
            {action}
        </div>
    );
}

export function Spinner({ label = 'Carregando...' }: { label?: string }) {
    return (
        <div className="nx-loading" role="status" aria-live="polite">
            <span className="nx-spinner nx-spinner--large" aria-hidden="true" />
            <span>{label}</span>
        </div>
    );
}

export function ExternalLink({ href, children, testId, className }: { href: string; children: React.ReactNode; testId?: string; className?: string }) {
    return (
        <a className={cx('nx-link', className)} href={href} target="_blank" rel="noopener noreferrer" data-testid={testId}>
            <span>{children}</span>
            <Icon name="external" size={14} />
        </a>
    );
}

export function Dialog({
    open,
    title,
    children,
    onClose,
    actions,
    testId,
}: {
    open: boolean;
    title: string;
    children?: React.ReactNode;
    onClose: () => void;
    actions: React.ReactNode;
    testId?: string;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        const focusable = dialogRef.current?.querySelector<HTMLElement>('button, [href], input, select, textarea');
        focusable?.focus();
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);
    if (!open) return null;
    const titleId = `dialog-${title.replace(/\W+/g, '-').toLowerCase()}`;
    return (
        <div className="nx-dialog-backdrop" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="nx-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef} data-testid={testId}>
                <h2 id={titleId} className="nx-dialog-title">
                    {title}
                </h2>
                {children ? <div className="nx-dialog-body">{children}</div> : null}
                <div className="nx-dialog-actions">{actions}</div>
            </div>
        </div>
    );
}

export function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="nx-info-row">
            <span className="nx-info-label">{label}</span>
            <span className="nx-info-value">{value}</span>
        </div>
    );
}

export function MenuRow({
    icon,
    label,
    description,
    onClick,
    href,
    tone = 'default',
    testId,
    trailing,
}: {
    icon?: IconName;
    label: string;
    description?: string;
    onClick?: () => void;
    href?: string;
    tone?: 'default' | 'danger';
    testId?: string;
    trailing?: React.ReactNode;
}) {
    const content = (
        <>
            {icon ? (
                <span className="nx-menu-icon">
                    <Icon name={icon} size={20} />
                </span>
            ) : null}
            <span className="nx-menu-text">
                <span className="nx-menu-label">{label}</span>
                {description ? <span className="nx-menu-description">{description}</span> : null}
            </span>
            <span className="nx-menu-trailing">{trailing ?? <Icon name="chevron" size={18} />}</span>
        </>
    );
    if (href) {
        return (
            <a className={cx('nx-menu-row', tone === 'danger' && 'nx-menu-row--danger')} href={href} target="_blank" rel="noopener noreferrer" data-testid={testId}>
                {content}
            </a>
        );
    }
    return (
        <button type="button" className={cx('nx-menu-row', tone === 'danger' && 'nx-menu-row--danger')} onClick={onClick} data-testid={testId}>
            {content}
        </button>
    );
}
