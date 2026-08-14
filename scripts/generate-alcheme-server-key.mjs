import { generateKeyPairSync } from "node:crypto";
import bs58 from "bs58";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const privateKeyPkcs8 = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
const publicKeySpki = publicKey.export({ format: "der", type: "spki" });
const serverPublicKey = bs58.encode(publicKeySpki.subarray(publicKeySpki.length - 32));

console.log(`ALCHEME_SERVER_PRIVATE_KEY_PKCS8_BASE64=${privateKeyPkcs8}`);
console.log(`ALCHEME_SERVER_PUBLIC_KEY=${serverPublicKey}`);
