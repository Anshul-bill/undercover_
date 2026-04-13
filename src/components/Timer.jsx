import React, { useEffect, useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { getTimerColor } from '../engine/timerController.js';
import { playSound, warmUpAudio } from '../engine/soundManager.js';

const COLOR_MAP = {
    green: 'var(--success)',
    yellow: 'var(--warning)',
    red: 'var(--danger)',
};

/**
 * Circular SVG countdown timer component.
 * Uses requestAnimationFrame for smooth arc animation across all browsers.
 */
export default function Timer({ durationSeconds, onExpire, onTick }) {
    const [displayRemaining, setDisplayRemaining] = useState(durationSeconds);
    const [smoothProgress, setSmoothProgress] = useState(1);
    const [ready, setReady] = useState(false);
    const startTimeRef = useRef(null);
    const rafRef = useRef(null);
    const expiredRef = useRef(false);
    const lastTickRef = useRef(durationSeconds);
    const onExpireRef = useRef(onExpire);
    const onTickRef = useRef(onTick);
    const mountedRef = useRef(true);

    // Clear mounted flag on unmount to prevent sounds after teardown
    useEffect(() => {
        return () => { mountedRef.current = false; };
    }, []);

    // Keep callback refs current without restarting the rAF loop
    useEffect(() => { onExpireRef.current = onExpire; }, [onExpire]);
    useEffect(() => { onTickRef.current = onTick; }, [onTick]);

    // Reset on duration change
    useEffect(() => {
        setDisplayRemaining(durationSeconds);
        setSmoothProgress(1);
        setReady(false);
        expiredRef.current = false;
        lastTickRef.current = durationSeconds;
        startTimeRef.current = null;
        cancelAnimationFrame(rafRef.current);
    }, [durationSeconds]);

    // Grace period before timer starts counting (allows screen transition)
    useEffect(() => {
        const delay = setTimeout(() => setReady(true), 1500);
        return () => clearTimeout(delay);
    }, [durationSeconds]);

    // rAF loop for smooth animation
    const tick = useCallback(() => {
        if (!startTimeRef.current) return;

        const elapsed = (performance.now() - startTimeRef.current) / 1000;
        const remaining = Math.max(0, durationSeconds - elapsed);
        const ceiled = Math.ceil(remaining);

        setSmoothProgress(remaining / durationSeconds);

        if (ceiled !== lastTickRef.current) {
            lastTickRef.current = ceiled;
            setDisplayRemaining(ceiled);
            onTickRef.current?.(ceiled);
            if (ceiled <= 5 && ceiled > 0 && mountedRef.current) playSound('tick');
        }

        if (remaining <= 0) {
            setDisplayRemaining(0);
            setSmoothProgress(0);
            if (!expiredRef.current) {
                expiredRef.current = true;
                if (mountedRef.current) playSound('alarm');
                setTimeout(() => onExpireRef.current?.(), 0);
            }
            return;
        }

        rafRef.current = requestAnimationFrame(tick);
    }, [durationSeconds]);

    // Start/stop the rAF loop based on ready state
    useEffect(() => {
        if (!ready) return;
        warmUpAudio(); // ensure AudioContext is running before timer sounds
        startTimeRef.current = performance.now();
        rafRef.current = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(rafRef.current);
            startTimeRef.current = null;
        };
    }, [ready, tick]);

    const circumference = 2 * Math.PI * 54;
    const color = COLOR_MAP[getTimerColor(displayRemaining)];

    return (
        <div className="relative w-[120px] h-[120px]">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                {/* Background track */}
                <circle
                    cx="60" cy="60" r="54"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="6"
                />
                {/* Progress arc */}
                <circle
                    cx="60" cy="60" r="54"
                    fill="none"
                    stroke={color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - smoothProgress)}
                    style={{ transition: 'stroke 0.3s ease' }}
                />
            </svg>
            {/* Center number — tabular-nums + min-width prevents digit width shift */}
            <motion.div
                className="absolute inset-0 flex items-center justify-center font-mono font-semibold"
                style={{
                    fontSize: 'var(--text-4xl)',
                    color,
                    fontVariantNumeric: 'tabular-nums',
                }}
                animate={{
                    scale: displayRemaining <= 5 && displayRemaining > 0 ? [1, 1.05, 1] : 1,
                    x: displayRemaining === 0 ? [0, -5, 5, -5, 5, -5, 0] : 0,
                }}
                transition={{
                    scale: { duration: 0.3 },
                    x: { duration: 0.3, times: [0, 0.14, 0.28, 0.42, 0.57, 0.71, 1] },
                }}
            >
                {displayRemaining}
            </motion.div>
            {/* ARIA live region */}
            <div
                className="sr-only"
                role="timer"
                aria-live="polite"
                aria-atomic="true"
            >
                {displayRemaining} seconds remaining
            </div>
        </div>
    );
}
