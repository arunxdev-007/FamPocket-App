package com.fampocket.app;
import java.security.MessageDigest;

public final class BetaPolicyTest {
    static void reject(Runnable check) {
        try { check.run(); throw new AssertionError("Expected rejection"); }
        catch (SecurityException expected) { }
    }

    public static void main(String[] args) throws Exception {
        String a = "a".repeat(64), b = "b".repeat(64);
        BetaPolicy.checkIdentity(a,a,a,5,6,6,"id","id");
        reject(() -> BetaPolicy.checkIdentity(a,b,a,5,6,6,"id","id"));
        reject(() -> BetaPolicy.checkIdentity(a,a,b,5,6,6,"id","id"));
        reject(() -> BetaPolicy.checkIdentity(a,a,a,5,5,5,"id","id"));
        reject(() -> BetaPolicy.checkIdentity(a,a,a,5,4,6,"id","id"));
        reject(() -> BetaPolicy.checkIdentity(a,a,a,5,6,7,"id","id"));
        reject(() -> BetaPolicy.checkIdentity(a,a,a,5,6,6,"other","id"));
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        String expected = BetaPolicy.hex(hash.digest(new byte[]{1}));
        hash.update((byte)1);
        BetaPolicy.checkFile(1,1,hash,expected);
        hash.update((byte)2);
        reject(() -> BetaPolicy.checkFile(1,1,hash,expected));
        reject(() -> BetaPolicy.checkFile(1,2,hash,expected));
        System.out.println("Beta identity, signer, version, length and digest checks passed");
    }
}
