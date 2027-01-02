"use client";

import { useState, useEffect, useRef } from "react";
import { Device, Call } from "@twilio/voice-sdk";
import { useLang } from "@/lib/i18n";
import { Phone, PhoneOff, Loader2 } from "lucide-react";

import { trackEvent } from "@/lib/analytics";

interface DemoCallButtonProps {
    businessType?: string;
    backendUrl?: string; // Optional custom backend URL (e.g. for Peto's branch)
    customLabel?: string;
    icon?: React.ReactNode;
    color?: string;
    variant?: "default" | "console";
}

export default function DemoCallButton({
    businessType = "taxi",
    backendUrl = "https://call-agent-65sb.onrender.com",
    customLabel,
    icon,
    color = "#7B61FF",
    variant = "default",
}: DemoCallButtonProps) {
    const { t } = useLang();

    const deviceRef = useRef<Device | null>(null);
    const [call, setCall] = useState<Call | null>(null);
    const [status, setStatus] = useState<"idle" | "connecting" | "active" | "error">("idle");
    const [userId, setUserId] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        return () => {
            if (deviceRef.current) {
                deviceRef.current.destroy();
            }
        };
    }, []);

    const handleStartCall = async () => {
        trackEvent("click_demo_cta", { business_type: businessType });

        try {
            setStatus("connecting");
            setErrorMsg("");

            // Cleanup previous device if exists
            if (deviceRef.current) {
                deviceRef.current.destroy();
                deviceRef.current = null;
            }

            // Use the provided backendUrl to fetch the Twilio token
            const tokenUrl = `${backendUrl.replace(/\/$/, "")}/twilio/token`;
            const response = await fetch(tokenUrl);
            if (!response.ok) {
                throw new Error(`Failed to fetch token from ${tokenUrl}`);
            }
            const data = await response.json();
            const token = data.token;
            const identity = data.identity;
            setUserId(identity);

            // iOS fix: Nechávame vybrať natívne audio parametre (bez vynúteného bitrate/sample rate)
            const newDevice = new Device(token, {
                codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU],
                edge: ["dublin", "frankfurt"],
                // Prioritizácia audio paketov v sieti
                dscp: true,
            });

            // Nastavenie mikrofónu pre elimináciu ozveny a šumu
            if (newDevice.audio) {
                await newDevice.audio.setAudioConstraints({
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    // Mono kanál pre lepšiu stabilitu a nižšiu spotrebu bandwidth
                    channelCount: 1,
                });
            }

            newDevice.on("error", (error) => {
                console.error("Twilio Device Error:", error);
                // Only show error if we are not idle or if the device wasn't just destroyed
                if (deviceRef.current === newDevice) {
                    setCall((currentCall) => {
                        if (!currentCall || currentCall.status() === "closed") {
                            setStatus("error");
                            setErrorMsg(error.message);
                        }
                        return currentCall;
                    });
                }
            });

            await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => {
                    reject(new Error("Registration timeout: nepodarilo sa pripojiť k sieti Twilio."));
                }, 10000);

                newDevice.once("registered", () => {
                    clearTimeout(timeout);
                    console.log("Twilio Voice Device registered");
                    resolve();
                });

                newDevice.register();
            });

            deviceRef.current = newDevice;

            // Connect and pass the business_type as a parameter
            const newCall = await newDevice.connect({
                params: {
                    source: "web-demo",
                    business_type: businessType
                },
            });

            newCall.on("accept", () => {
                trackEvent("start_demo_call", { business_type: businessType });
                setStatus("active");
                console.log("Call accepted");
            });

            newCall.on("disconnect", () => {
                console.log("Call disconnected event");
                handleEndCall();
                setTimeout(() => {
                    window.location.reload();
                }, 500);
            });

            newCall.on("error", (error) => {
                console.error("Call error:", error);
                setStatus("error");
                setErrorMsg(error.message);
                handleEndCall();
            });

            setCall(newCall);
        } catch (error: unknown) {
            console.error("Failed to start call:", error);
            setStatus("error");
            setErrorMsg(error instanceof Error ? error.message : "Unknown error occurred");
        }
    };

    const handleEndCall = () => {
        // 1. Frontend SDK Disconnect (WebRTC)
        if (call) {
            try {
                call.disconnect();
            } catch (e) {
                console.error("Error disconnecting call:", e);
            }
            setCall(null);
        }

        if (deviceRef.current) {
            try {
                // Destroying the device removes all listeners and stops background errors
                deviceRef.current.destroy();
            } catch (e) {
                console.error("Error destroying device:", e);
            }
            deviceRef.current = null;
        }

        // 2. Server-side Hangup Failsafe (Twilio REST API)
        if (userId) {
            const hangupUrl = `${backendUrl.replace(/\/$/, "")}/twilio/hangup-by-identity`;
            fetch(hangupUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ identity: userId })
            }).catch(err => console.error("Hangup failsafe failed:", err));
        }

        setStatus("idle");
        // Clear error message when manually ending a call or returning to idle
        setErrorMsg("");

        // The disconnect listener refreshes the current page for the next demo call.

    };

    const label = customLabel || t.demoCall.tryDemo;

    if (variant === "console") {
        return (
            <div className="flex flex-col items-center w-full">
                {status === "idle" || status === "error" ? (
                    <button
                        type="button"
                        onClick={handleStartCall}
                        className="relative overflow-hidden group w-full max-w-[290px] sm:w-auto sm:min-w-[270px] inline-flex items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 sm:px-8 sm:py-4 text-sm sm:text-[15px] font-bold text-white transition-all duration-200 hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                        style={{
                            background: `linear-gradient(135deg, ${color} 0%, #5b3df5 100%)`,
                            boxShadow:
                                "0 10px 32px rgba(123, 97, 255, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.14) inset, 0 1px 0 rgba(255, 255, 255, 0.28) inset",
                        }}
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out" />
                        {icon || <Phone className="w-4 h-4 relative z-10 shrink-0" />}
                        <span className="relative z-10 whitespace-nowrap">{label}</span>
                    </button>
                ) : status === "connecting" ? (
                    <button
                        type="button"
                        disabled
                        className="w-full max-w-[290px] sm:w-auto sm:min-w-[270px] inline-flex items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 sm:px-8 sm:py-4 text-sm sm:text-[15px] font-bold text-white/90 opacity-85 cursor-not-allowed"
                        style={{ background: color }}
                    >
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span className="whitespace-nowrap">{t.demoCall.connecting}</span>
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={handleEndCall}
                        className="w-full max-w-[290px] sm:w-auto sm:min-w-[270px] inline-flex items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 sm:px-8 sm:py-4 text-sm sm:text-[15px] font-bold text-white shadow-lg transition-all active:scale-[0.98] cursor-pointer"
                        style={{
                            backgroundColor: "#ef4444",
                            boxShadow: "0 10px 28px rgba(239, 68, 68, 0.42)",
                        }}
                    >
                        <PhoneOff className="w-4 h-4 shrink-0" />
                        <span className="whitespace-nowrap">{t.demoCall.endCall}</span>
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse-glow ml-0.5" />
                    </button>
                )}

                {status === "error" && (
                    <p className="text-red-400 text-xs mt-2 text-center max-w-xs">{errorMsg}</p>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center w-full">
            {status === "idle" || status === "error" ? (
                <button
                    onClick={handleStartCall}
                    className="btn-primary btn-xl w-full flex items-center justify-center gap-2 relative overflow-hidden group"
                    style={{ background: color, borderColor: color, cursor: "pointer" }}
                >
                    <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-in-out" />
                    {icon || <Phone className="w-5 h-5 relative z-10" />}
                    <span className="relative z-10 whitespace-nowrap">{label}</span>
                </button>
            ) : status === "connecting" ? (
                <button
                    disabled
                    className="btn-primary btn-xl w-full flex items-center justify-center gap-2 opacity-80 cursor-not-allowed"
                    style={{ background: color, borderColor: color }}
                >
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="whitespace-nowrap">{t.demoCall.connecting}</span>
                </button>
            ) : (
                <button
                    onClick={handleEndCall}
                    className="btn-xl w-full flex items-center justify-center gap-2 rounded-full font-semibold transition-all shadow-lg active:scale-95"
                    style={{ backgroundColor: "#ef4444", color: "white", padding: "0.875rem 2rem", cursor: "pointer" }}
                >
                    <PhoneOff className="w-5 h-5" />
                    <span className="whitespace-nowrap">{t.demoCall.endCall}</span>
                    <div className="w-2 h-2 rounded-full bg-white animate-pulse-glow ml-2" />
                </button>
            )}

            {status === "error" && (
                <p className="text-red-400 text-sm mt-2 text-center max-w-xs">{errorMsg}</p>
            )}
        </div>
    );
}
