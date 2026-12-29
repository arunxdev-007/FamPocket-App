package com.fampocket.app;

import java.security.MessageDigest;
import java.util.Locale;

/** Fail closed on signer rotation until a signing lineage is reviewed explicitly. */
final class BetaPolicy {
    static final int LIMIT = 100 * 1024 * 1024;
    static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(String.format(Locale.ROOT, "%02x", b & 255));
        return out.toString();
    }
    static void check(boolean ok) {
        if (!ok) throw new SecurityException("Incompatible beta package");
    }
    static void checkFile(long size, int expected, MessageDigest hash, String digest) {
        check(size == expected && size > 0 && size <= LIMIT && hex(hash.digest()).equals(digest));
    }
    static void checkIdentity(String installed, String archive, String claimed, long current,
                              long next, long code, String actualId, String expectedId) {
        check(installed.matches("[0-9a-f]{64}") && installed.equals(archive) && installed.equals(claimed)
                && current > 0 && next > current && next == code && actualId.equals(expectedId));
    }
}
