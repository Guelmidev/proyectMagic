package com.canjemtg.service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthRateLimiter {

    private static final int MAX_LOGIN_ATTEMPTS = 15;
    private static final long LOGIN_WINDOW_MS = 5 * 60 * 1000L;

    private static final int MAX_REGISTER_ATTEMPTS = 8;
    private static final long REGISTER_WINDOW_MS = 15 * 60 * 1000L;

    private static final int MAX_RESET_ATTEMPTS = 6;
    private static final long RESET_WINDOW_MS = 15 * 60 * 1000L;

    private static final int MAX_TRACKED_KEYS = 2000;

    private final boolean enabled;
    private final ConcurrentHashMap<String, Deque<Long>> buckets = new ConcurrentHashMap<>();

    public AuthRateLimiter(@Value("${app.auth.rate-limit.enabled:true}") boolean enabled) {
        this.enabled = enabled;
    }

    public void checkLogin(String clientIp) {
        check("login:" + normalizeIp(clientIp), MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS,
                "Demasiados intentos de inicio de sesión. Espera unos minutos e inténtalo de nuevo.");
    }

    public void checkRegister(String clientIp) {
        check("register:" + normalizeIp(clientIp), MAX_REGISTER_ATTEMPTS, REGISTER_WINDOW_MS,
                "Demasiados registros desde esta dirección. Espera unos minutos.");
    }

    public void checkPasswordReset(String clientIp) {
        check("reset:" + normalizeIp(clientIp), MAX_RESET_ATTEMPTS, RESET_WINDOW_MS,
                "Demasiadas solicitudes de recuperación. Espera unos minutos.");
    }

    private void check(String key, int maxAttempts, long windowMs, String message) {
        if (!enabled) {
            return;
        }
        long now = System.currentTimeMillis();
        if (buckets.size() > MAX_TRACKED_KEYS) {
            buckets.clear();
        }
        Deque<Long> timestamps = buckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            long cutoff = now - windowMs;
            while (!timestamps.isEmpty() && timestamps.peekFirst() < cutoff) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxAttempts) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message);
            }
            timestamps.addLast(now);
        }
    }

    private String normalizeIp(String ip) {
        return (ip == null || ip.isBlank()) ? "unknown" : ip.trim();
    }
}
