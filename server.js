// server.js
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const https = require('https'); // Keeping HTTPS as it's good practice, even for local

const app = express();
const port = 9000;

// --- HTTPS Configuration ---
let httpsOptions;
try {
    httpsOptions = {
        key: fs.readFileSync(path.join(__dirname, 'key.pem')),
        cert: fs.readFileSync(path.join(__dirname, 'cert.pem'))
    };
    console.log("[SERVER] SSL certificates loaded successfully for HTTPS.");
} catch (err) {
    console.error("[SERVER] SSL certificates (key.pem, cert.pem) not found. Please generate them.");
    httpsOptions = null;
}
// --- End HTTPS Configuration ---

app.use(express.static(path.join(__dirname, 'public')));

// Endpoint for custom latency pings
app.get('/latency-test', (req, res) => {
    // console.log('[SERVER] Custom latency ping');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendStatus(204); // No Content is fine for a ping
});

// Endpoint for custom duration-based download
// server.js - /download-test-duration endpoint
app.get('/download-test-duration', (req, res) => {
    const workerId = req.query.worker || 'unknown_worker';
    console.log(`[SERVER] Worker ${workerId} - DOWNLOAD DURATION V3 START`);

    res.setHeader('Content-Type', 'application/octet-stream');
    // Let's try without aggressive no-cache. Browsers usually don't cache streams anyway.
    // res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    // res.setHeader('Pragma', 'no-cache');
    // res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff'); // Good practice

    const chunkSize = 1024 * 64; // 64KB
    let connectionAlive = true; // Assume alive until proven otherwise
    let totalBytesSentByServer = 0;
    const maxServerSafetyBytes = 500 * 1024 * 1024; // Safety limit: 500MB, server stops even if client doesn't close

    function logAndCleanup(reason) {
        if (connectionAlive) {
            console.log(`[SERVER] Worker ${workerId} - DOWNLOAD CLEANUP. Reason: ${reason}. Sent: ${formatBytes(totalBytesSentByServer)}.`);
            connectionAlive = false;
            if (res.socket && !res.socket.destroyed) {
                // console.log(`[SERVER] Worker ${workerId} - Destroying socket.`);
                res.socket.destroy(); 
            }
            if (!res.writableEnded && !res.finished) {
                // console.log(`[SERVER] Worker ${workerId} - Ending response.`);
                res.end();
            }
        }
    }
    
    // Helper to format bytes for logging
    function formatBytes(bytes) {
        if (bytes < 1024) return bytes + ' B';
        else if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
        else return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    req.on('error', (err) => { logAndCleanup(`REQUEST_ERROR: ${err.message}`); });
    req.on('close', () => { logAndCleanup("REQUEST_CLOSE"); }); // This is the key one
    req.on('aborted', () => { logAndCleanup("REQUEST_ABORTED"); });

    res.on('error', (err) => { logAndCleanup(`RESPONSE_ERROR: ${err.message}`); });
    res.on('close', () => { logAndCleanup("RESPONSE_CLOSE"); }); // Underlying connection for res closed
    res.on('finish', () => { 
        // console.log(`[SERVER] Worker ${workerId} - Response stream 'finish'. Sent: ${formatBytes(totalBytesSentByServer)}.`);
        connectionAlive = false; 
    });
    
    // Start sending data
    // We'll use a direct recursive call after write, or after drain
    // This avoids deep stacks with process.nextTick if the connection is very fast
    // and gives the event loop a chance to process I/O (like socket close)
    // more readily than a tight nextTick loop MIGHT.

    function sendNextChunk() {
        if (!connectionAlive) {
            // console.log(`[SERVER] Worker ${workerId} - sendNextChunk: bailing, connection not alive.`);
            return;
        }
        if (totalBytesSentByServer >= maxServerSafetyBytes) {
            logAndCleanup("SERVER_SAFETY_BYTE_LIMIT_REACHED");
            return;
        }

        const buffer = crypto.randomBytes(chunkSize);
        try {
            // Check socket status before every write
            if ((res.socket && res.socket.destroyed) || res.writableEnded || res.finished) {
                logAndCleanup("SOCKET_ENDED_PRE_WRITE_IN_SENDNEXTCHUNK");
                return;
            }

            const canWriteMore = res.write(buffer);
            totalBytesSentByServer += chunkSize;

            if (canWriteMore) {
                if (connectionAlive) { // Double check before recursing
                    // Using setImmediate to yield to I/O polling between chunks
                    // This gives 'close' events a better chance to be processed.
                    setImmediate(sendNextChunk); 
                }
            } else { // Need to wait for drain
                if (connectionAlive && res.socket && !res.socket.destroyed && !res.writableEnded) {
                    // console.log(`[SERVER] Worker ${workerId} - Waiting for drain. Sent: ${formatBytes(totalBytesSentByServer)}`);
                    res.once('drain', () => {
                        // console.log(`[SERVER] Worker ${workerId} - Drain event. Resuming send.`);
                        if (connectionAlive) sendNextChunk(); // Resume only if still alive
                    });
                } else {
                    logAndCleanup("DRAIN_NOT_POSSIBLE_STOP");
                }
            }
        } catch (writeError) {
            logAndCleanup(`WRITE_ERROR: ${writeError.message}`);
        }
    }

    // Send the first chunk
    if (connectionAlive) {
        // console.log(`[SERVER] Worker ${workerId} - Initiating first chunk send.`);
        sendNextChunk();
    } else {
        logAndCleanup("CONNECTION_DEAD_BEFORE_FIRST_SEND");
    }
});

// Endpoint for custom upload test
app.post('/upload-test', (req, res) => {
    // console.log('[SERVER] Custom upload request');
    let receivedBytes = 0;
    req.on('data', (chunk) => {
        receivedBytes += chunk.length;
    });
    req.on('error', (err) => {
        console.error('[SERVER] Error on upload request stream:', err);
    });
    req.on('end', () => {
        // console.log(`[SERVER] Custom upload received ${receivedBytes} bytes`);
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendStatus(200);
    });
});

// Serve main HTML
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// --- Start Server ---
if (httpsOptions && httpsOptions.key && httpsOptions.cert) {
    https.createServer(httpsOptions, app).listen(port, '0.0.0.0', () => {
        console.log(`HTTPS Custom Speedtest server running. Access it at:`);
        console.log(`  - Local machine: https://localhost:${port}`);
        console.log(`  - LAN (example): https://YOUR_MACHINE_IP:${port}`);
    });
} else {
    console.warn("[SERVER] Starting HTTP server because SSL certificates are missing.");
    app.listen(port, '0.0.0.0', () => {
        console.log(`HTTP Custom Speedtest server (FALLBACK) running. Access it at:`);
        console.log(`  - Local machine: http://localhost:${port}`);
        console.log(`  - LAN (example): http://YOUR_MACHINE_IP:${port}`);
    });
}