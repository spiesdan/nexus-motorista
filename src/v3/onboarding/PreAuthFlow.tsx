/**
 * Pré-login da base nativa P5 (Nexus).
 *
 * Por decisão (D-24 revisada / P5 §0): apenas boas-vindas e login por
 * e-mail+senha. OTP/SMS, signup público, self-hosted/link de instância,
 * recuperação de senha e login social ficam fora desta base; as telas
 * correspondentes saem do fluxo e voltam somente se houver contrato Nexus.
 */
import React, { useState } from 'react';
import SignInScreen, { type AuthMethod } from '../screens/SignInScreen';
import { WelcomeScreen } from './WelcomeScreen';
import { SignedOutScreen } from '../session/SignedOutScreen';
import { clearSignOut, discardKeptWork, useSignOutNotice } from '../session/signedOut';
import type { InstanceLink } from '../connection/instanceLink';

type Step = 'welcome' | 'email' | 'signedOut';

export interface PreAuthFlowProps {
    organizationName: string;
    host?: string;
    /** Mantido por compatibilidade; links de instância ficam desligados na base P5. */
    linkedHost?: string;
    authMethods?: AuthMethod[];
    defaultAuthMethod?: 'phone' | 'password';
    onSignIn?: (identity: string, password: string) => Promise<void>;
    onOtpVerified?: (driver: unknown) => void;
    onLinkInstance?: (link: InstanceLink) => void;
    onUnlinkInstance?: () => void;
    openedLink?: InstanceLink | null;
    onOpenedLinkHandled?: () => void;
}

export function PreAuthFlow({ organizationName, onSignIn }: PreAuthFlowProps) {
    const signOut = useSignOutNotice();
    const [step, setStep] = useState<Step>(() => (signOut ? 'signedOut' : 'welcome'));

    if (step === 'signedOut' && signOut) {
        return (
            <SignedOutScreen
                notice={signOut}
                onSignIn={() => setStep('email')}
                onDifferentAccount={() => {
                    discardKeptWork(signOut.driverId);
                    clearSignOut();
                    setStep('welcome');
                }}
            />
        );
    }

    if (step === 'email') {
        return (
            <SignInScreen
                onSignIn={onSignIn ?? (() => Promise.reject(new Error('Sign-in is not configured')))}
                organizationName={organizationName}
                onBack={() => setStep(signOut ? 'signedOut' : 'welcome')}
            />
        );
    }

    return <WelcomeScreen organizationName={organizationName} onSignIn={() => setStep('email')} />;
}

export default PreAuthFlow;
