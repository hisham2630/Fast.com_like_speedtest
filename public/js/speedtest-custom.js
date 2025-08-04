// public/js/speedtest-custom.js
(function() {
    // --- DOM Elements ---
    const speedValueElem = document.getElementById('speed-value');
    const speedUnitsElem = document.getElementById('speed-units');
    const progressIndicator = document.getElementById('speed-progress-indicator');
    const progressIcon = document.getElementById('speed-progress-indicator-icon');

    const showMoreDetailsLink = document.getElementById('show-more-details-link');
    const extraDetailsContainer = document.getElementById('extra-details-container');
    const latencyValueElem = document.getElementById('latency-value');
    const bufferbloatValueElem = document.getElementById('bufferbloat-value');
    const uploadValueElem = document.getElementById('upload-value');

    const downMbValueElem = document.getElementById('down-mb-value');
    const upMbValueElem = document.getElementById('up-mb-value');

    const settingsLink = document.getElementById('settings-link');
    const testConfigContainer = document.getElementById('test-config-container');
    const minConnectionsInput = document.getElementById('min-connections-input');
    const maxConnectionsInput = document.getElementById('max-connections-input');
    const minDurationInput = document.getElementById('min-duration-input');
    const maxDurationInput = document.getElementById('max-duration-input');
    const measureLatencyDuringUploadInput = document.getElementById('measure-latency-during-upload');
    const alwaysShowMetricsInput = document.getElementById('always-show-metrics-input');
    const persistConfigInput = document.getElementById('persist-config-input');
    const resetConfigBtn = document.getElementById('reset-config');
    const applyConfigBtn = document.getElementById('apply-config');
    const cancelConfigBtn = document.getElementById('cancel-config');

    const errorMsgElem = document.getElementById('error-results-msg');
    const unstableMsgElem = document.getElementById('unstable-results-msg');

    const userLocationElem = document.getElementById('user-location');
    const userIpElem = document.getElementById('user-ip');
    const userIspElem = document.getElementById('user-isp');
    const serverLocationsElem = document.getElementById('server-locations');

    const languageSelectorBtn = document.getElementById('language-selector-btn');
    const languageSelectorDropdown = document.getElementById('language-selector');
    const languageSelectorIconOriginal = document.getElementById('language-selector-icon'); // Keep original icon ref


    // --- State & Configuration ---
    let currentTestController = null;
    let testConfig = {};
    let mainDownloadTestCompleted = false;
    let advancedTestsRunning = false;
    let detailsAreVisible = false;

    let currentLanguage = 'en';
    let allLanguageStrings = {};
    let localizedStrings = {}; // To store strings for the current language

    const DEFAULT_CONFIG = {
        minConnections: 1,
        maxConnections: 3, 
        minDuration: 5,
        maxDuration: 10, 
        measureLoadedLatencyDuringUpload: false,
        alwaysShowMetrics: false,
        latencyRuns: 5,
        downloadEndpoint: '/download-test-duration',
        uploadEndpoint: '/upload-test',
        latencyEndpoint: '/latency-test',
        uploadChunkSize: 1024 * 256, // 256KB
    };

    // --- Helper Functions ---
    function average(arr) {
        if (!arr || arr.length === 0) return 0;
        const validNumbers = arr.filter(n => typeof n === 'number' && isFinite(n));
        if (validNumbers.length === 0) return 0;
        return validNumbers.reduce((a, b) => a + b, 0) / validNumbers.length;
    }
    function formatSpeed(mbps) {
        if (isNaN(mbps) || !isFinite(mbps)) return '---';
        if (mbps < 0.000001 && mbps >= 0) return '0';
        if (mbps < 0.001 && mbps > 0) return (mbps * 1000 * 1000).toFixed(0);
        if (mbps < 1 && mbps > 0) return (mbps * 1000).toFixed(0);
        if (mbps < 10) return mbps.toFixed(1);
        if (mbps < 1000) return Math.round(mbps).toString();
        return (mbps / 1000).toFixed(1);
    }
    function getSpeedUnits(mbps) {
        const units = localizedStrings.speed_units || {bps: "bps", kbps: "Kbps", mbps: "Mbps", gbps: "Gbps"};
        if (isNaN(mbps) || !isFinite(mbps)) return '';
        if (mbps < 0.000001 && mbps >= 0) return units.bps;
        if (mbps < 0.001 && mbps > 0) return units.bps;
        if (mbps < 1 && mbps > 0) return units.kbps;
        if (mbps < 1000) return units.mbps;
        return units.gbps;
    }
    function formatBytesToMB(bytes) {
        if (bytes === 0) return '0';
        const mb = bytes / (1024 * 1024);
        if (mb < 0.01) return (bytes / 1024).toFixed(1) + (localizedStrings.byte_unit_kb || 'KB');
        if (mb < 10) return mb.toFixed(1);
        return Math.round(mb).toString();
    }
    function addClass(element, className) { if (element) element.classList.add(className); }
    function removeClass(element, className) { if (element) element.classList.remove(className); }
    function toggleClass(element, className) { if (element) element.classList.toggle(className); }


    // --- NEW Localization Functions ---
    async function fetchLanguageData() {
        try {
            const response = await fetch('/languages.json'); 
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            allLanguageStrings = await response.json();
            
            const browserLangFull = navigator.language; // e.g., en-US
            const browserLangShort = browserLangFull.split('-')[0]; // e.g., en

            let initialLang = 'en'; 
            if (allLanguageStrings[browserLangFull]) {
                initialLang = browserLangFull;
            } else if (allLanguageStrings[browserLangShort]) {
                initialLang = browserLangShort;
            } else if (allLanguageStrings['en']) {
                initialLang = 'en';
            } else { // Absolute fallback
                initialLang = Object.keys(allLanguageStrings)[0] || 'en';
            }
            setLanguage(initialLang);
        } catch (error) {
            console.error('[CUSTOM_JS] Failed to load language data:', error);
            localizedStrings = createFallbackEnglishStrings();
            applyLocalization(); 
        }
    }
    function createFallbackEnglishStrings() {
        console.warn("[CUSTOM_JS] Using fallback English strings.");
        return {
            "show_more_info": "Show more info", "hide_info": "Hide info", 
            "your_internet_speed": "Your Internet speed is",
            "page_title": "Internet Speed Test", "settings_button": "Settings",
            "speed_units": {bps: "bps", kbps: "Kbps", mbps: "Mbps", gbps: "Gbps"},
            "byte_unit_kb": "KB", "user_location_default": "Local Area",
            "user_ip_default": "127.0.0.1 (Device)", "user_isp_default": "Your Network",
            "server_location_default": "Local Test Server",
            // Add other essential keys from DEFAULT_CONFIG that need text
            ...DEFAULT_CONFIG // To ensure settings keys have default values
        };
    }
    function setLanguage(langCode) {
        if (allLanguageStrings[langCode]) {
            currentLanguage = langCode;
            localizedStrings = allLanguageStrings[langCode];
            console.log(`[CUSTOM_JS] Language set to: ${langCode}`);
            applyLocalization();
            updateLanguageSelectorButtonText(langCode);
            document.body.setAttribute('language', langCode); 
            document.documentElement.lang = langCode.split('-')[0];
        } else {
            console.warn(`[CUSTOM_JS] Language code "${langCode}" not found.`);
        }
    }
    function applyLocalization() {
        if (!localizedStrings || Object.keys(localizedStrings).length === 0) {
            console.warn('[CUSTOM_JS] No localized strings available to apply.');
            return;
        }
        document.querySelectorAll('[loc-str]').forEach(elem => {
            const key = elem.getAttribute('loc-str');
            if (localizedStrings[key] !== undefined) {
                elem.innerHTML = localizedStrings[key];
            }
        });
        document.title = localizedStrings.page_title || "Internet Speed Test";
        showExtraDetails(detailsAreVisible); 
        updateSettingsButtonText();
        updateClientInfoDisplay(); // Localize client info placeholders

        const mainWrapper = document.querySelector('.wrapper'); 
        if (mainWrapper) {
            if (localizedStrings.rightAligned) { addClass(mainWrapper, 'rtl-layout'); document.documentElement.setAttribute('dir', 'rtl'); }
            else { removeClass(mainWrapper, 'rtl-layout'); document.documentElement.setAttribute('dir', 'ltr'); }
        }
    }
    function updateLanguageSelectorButtonText(langCode) {
        if (!languageSelectorBtn || !languageSelectorDropdown) return;
        const selectedOption = languageSelectorDropdown.querySelector(`a.language-option[hreflang="${langCode}"]`);
        let buttonText = "English (US)"; 
        if (selectedOption) {
            buttonText = selectedOption.textContent;
        } else {
            const genericCode = langCode.split('-')[0];
            const genericOption = languageSelectorDropdown.querySelector(`a.language-option[hreflang="${genericCode}"]`) || 
                                  languageSelectorDropdown.querySelector(`a.language-option[hreflang^="${genericCode}-"]`) ||
                                  languageSelectorDropdown.querySelector(`a.language-option[hreflang="en"]`);
            if (genericOption) buttonText = genericOption.textContent;
        }
        // Reconstruct button content to preserve icon
        languageSelectorBtn.innerHTML = ''; // Clear existing
        languageSelectorBtn.appendChild(document.createTextNode(buttonText + " "));
        if (languageSelectorIconOriginal) {
            languageSelectorBtn.appendChild(languageSelectorIconOriginal.cloneNode(true));
        } else { // Fallback if original icon somehow lost
            const newIcon = document.createElement('span');
            newIcon.className = 'oc-icon oc-icon-keyboard_arrow_down';
            newIcon.id = 'language-selector-icon';
            languageSelectorBtn.appendChild(newIcon);
        }
    }
    function updateSettingsButtonText() {
        if (settingsLink && localizedStrings.settings_button) {
            const icon = settingsLink.querySelector('.oc-icon-settings');
            settingsLink.innerHTML = ""; 
            if (icon) settingsLink.appendChild(icon.cloneNode(true));
            settingsLink.appendChild(document.createTextNode(" " + localizedStrings.settings_button));
        }
    }

    // --- UI Update Functions ---
    function updateSpeedDisplay(mbps) { /* ... (same as before) ... */ 
        if (speedValueElem) speedValueElem.textContent = formatSpeed(mbps);
        if (speedUnitsElem) speedUnitsElem.textContent = getSpeedUnits(mbps);
    }
    function updateLatencyDisplay(type, ms) { /* ... (same as before) ... */ 
        const elem = type === 'unloaded' ? latencyValueElem : bufferbloatValueElem;
        if (elem) elem.textContent = (ms === '...' || typeof ms !== 'number' || isNaN(ms)) ? '...' : Math.round(ms);
    }
    function updateUploadDisplay(mbps) { /* ... (same as before) ... */ 
        if (uploadValueElem) uploadValueElem.textContent = formatSpeed(mbps);
    }
    function updateMbCounters(type, bytes) { /* ... (same as before) ... */ 
        const elem = type === 'download' ? downMbValueElem : upMbValueElem;
        if (elem) elem.textContent = formatBytesToMB(bytes);
    }
    function setProgressState(state) { /* ... (same as before) ... */ 
        if (!progressIndicator || !progressIcon) return;
        progressIndicator.className = 'speed-progress-indicator circle'; 
        progressIcon.className = 'oc-icon speed-progress-indicator-icon'; 
        if (state === 'in-progress') { addClass(progressIndicator, 'in-progress'); addClass(progressIcon, 'oc-icon-pause'); }
        else { addClass(progressIcon, 'oc-icon-refresh'); addClass(progressIndicator, state); }
    }
    function showError(messageKeyOrLiteral) { /* ... (same as before, uses localizedStrings) ... */ 
        if (errorMsgElem) {
            const message = localizedStrings[messageKeyOrLiteral] || messageKeyOrLiteral;
            errorMsgElem.innerHTML = `* ${message}`;
            errorMsgElem.style.display = 'block';
        }
        if (unstableMsgElem) unstableMsgElem.style.display = 'none';
    }
    function hideError() { /* ... (same as before) ... */ 
        if (errorMsgElem) errorMsgElem.style.display = 'none';
        if (unstableMsgElem) unstableMsgElem.style.display = 'none';
    }
    function updateClientInfoDisplay() { /* ... (same as before, uses localizedStrings) ... */ 
        if (userLocationElem) userLocationElem.textContent = localizedStrings.user_location_default || "Local Area";
        if (userIpElem) userIpElem.textContent = localizedStrings.user_ip_default || "127.0.0.1 (Device)";
        if (userIspElem) userIspElem.textContent = localizedStrings.user_isp_default || "Your Network";
        if (serverLocationsElem) serverLocationsElem.textContent = localizedStrings.server_location_default || "Local Test Server";
    }
    function showExtraDetails(show) { /* ... (same as before, uses localizedStrings) ... */ 
        if (!extraDetailsContainer || !showMoreDetailsLink) return;
        detailsAreVisible = show;
        extraDetailsContainer.style.display = show ? 'block' : 'none';
        extraDetailsContainer.dataset.wasVisible = show.toString();
        const moreInfoTextKey = "show_more_info";
        const hideInfoTextKey = "hide_info";
        let linkText = "";
        if (show) { linkText = localizedStrings[hideInfoTextKey] || (localizedStrings.show_more_info ? localizedStrings.show_more_info.replace("Show", "Hide").replace("Afficher", "Masquer").replace("Visa", "Dölj") : "Hide Info"); }
        else { linkText = localizedStrings[moreInfoTextKey] || "Show more info"; }
        showMoreDetailsLink.innerHTML = linkText;
        showMoreDetailsLink.style.display = 'block';
    }

    // --- Settings Logic ---
    function loadSettings() { /* ... (same as before) ... */ 
        const newConfig = { ...DEFAULT_CONFIG };
        const persisted = persistConfigInput?.checked || localStorage.getItem('fc_persisted') === 'true';
        if(persistConfigInput && persisted) persistConfigInput.checked = true;
        newConfig.minConnections = parseInt(persisted ? localStorage.getItem('fc_minConnections') : minConnectionsInput?.value) || DEFAULT_CONFIG.minConnections;
        newConfig.maxConnections = parseInt(persisted ? localStorage.getItem('fc_maxConnections') : maxConnectionsInput?.value) || DEFAULT_CONFIG.maxConnections;
        newConfig.minDuration = parseInt(persisted ? localStorage.getItem('fc_minDuration') : minDurationInput?.value) || DEFAULT_CONFIG.minDuration;
        newConfig.maxDuration = parseInt(persisted ? localStorage.getItem('fc_maxDuration') : maxDurationInput?.value) || DEFAULT_CONFIG.maxDuration;
        newConfig.measureLoadedLatencyDuringUpload = (persisted ? localStorage.getItem('fc_measureLoaded') === 'true' : measureLatencyDuringUploadInput?.checked) || false;
        newConfig.alwaysShowMetrics = (persisted ? localStorage.getItem('fc_alwaysShow') === 'true' : alwaysShowMetricsInput?.checked) || false;
        testConfig = newConfig;
        applySettingsToUI();
    }
    function applySettingsToUI() { /* ... (same as before) ... */ 
        if (minConnectionsInput) minConnectionsInput.value = testConfig.minConnections;
        if (maxConnectionsInput) maxConnectionsInput.value = testConfig.maxConnections;
        if (minDurationInput) minDurationInput.value = testConfig.minDuration;
        if (maxDurationInput) maxDurationInput.value = testConfig.maxDuration;
        if (measureLatencyDuringUploadInput) measureLatencyDuringUploadInput.checked = testConfig.measureLoadedLatencyDuringUpload;
        if (alwaysShowMetricsInput) alwaysShowMetricsInput.checked = testConfig.alwaysShowMetrics;
    }
    function saveSettings() { /* ... (same as before) ... */ 
        testConfig.minConnections = parseInt(minConnectionsInput?.value) || DEFAULT_CONFIG.minConnections;
        testConfig.maxConnections = parseInt(maxConnectionsInput?.value) || DEFAULT_CONFIG.maxConnections;
        testConfig.minDuration = parseInt(minDurationInput?.value) || DEFAULT_CONFIG.minDuration;
        testConfig.maxDuration = parseInt(maxDurationInput?.value) || DEFAULT_CONFIG.maxDuration;
        testConfig.measureLoadedLatencyDuringUpload = measureLatencyDuringUploadInput?.checked || false;
        testConfig.alwaysShowMetrics = alwaysShowMetricsInput?.checked || false;
        if (persistConfigInput?.checked) {
            localStorage.setItem('fc_persisted', 'true');
            localStorage.setItem('fc_minConnections', testConfig.minConnections);
            localStorage.setItem('fc_maxConnections', testConfig.maxConnections);
            localStorage.setItem('fc_minDuration', testConfig.minDuration);
            localStorage.setItem('fc_maxDuration', testConfig.maxDuration);
            localStorage.setItem('fc_measureLoaded', testConfig.measureLoadedLatencyDuringUpload.toString());
            localStorage.setItem('fc_alwaysShow', testConfig.alwaysShowMetrics.toString());
        } else {
            localStorage.removeItem('fc_persisted');
            ['minConnections', 'maxConnections', 'minDuration', 'maxDuration', 'measureLoaded', 'alwaysShow'].forEach(k => localStorage.removeItem(`fc_${k}`));
        }
        toggleSettingsPanel(false);
    }
    function resetSettingsToDefault() { /* ... (same as before) ... */ 
        testConfig = { ...DEFAULT_CONFIG };
        if (persistConfigInput) persistConfigInput.checked = false;
        localStorage.removeItem('fc_persisted');
        ['minConnections', 'maxConnections', 'minDuration', 'maxDuration', 'measureLoaded', 'alwaysShow'].forEach(k => localStorage.removeItem(`fc_${k}`));
        applySettingsToUI();
    }
    function toggleSettingsPanel(show) { /* ... (same as before) ... */ 
        if (!testConfigContainer || !extraDetailsContainer) return;
        if (show) { extraDetailsContainer.style.display = 'none'; testConfigContainer.style.display = 'block'; }
        else { testConfigContainer.style.display = 'none'; showExtraDetails(testConfig.alwaysShowMetrics || extraDetailsContainer.dataset.wasVisible === 'true'); }
    }

    // --- Core Test Logic ---
    async function measureLatency(endpoint, runs, signal) { /* ... (same as previous robust version) ... */ 
        const times = [];
        for (let i = 0; i < runs; i++) {
            if (signal.aborted) throw { name: 'AbortError', message: 'Latency test aborted' };
            const start = performance.now();
            try { await fetch(`${endpoint}?ts=${Date.now()}`, { cache: 'no-store', mode: 'no-cors', signal }); times.push(performance.now() - start); }
            catch (e) { if (e.name === 'AbortError') throw e; times.push(Infinity); }
            if (i < runs - 1 && !signal.aborted) await new Promise(resolve => setTimeout(resolve, 60));
        }
        return average(times);
    }
    async function workerDownload(id, url, duration, signal, onChunkComplete) { /* ... (same robust version from previous response, with localAbortController logic) ... */ 
        let bytesDownloaded = 0; const startTime = performance.now(); let reader;
        const localAbortController = new AbortController(); 
        let durationTimerId = null; let externalAbortListener = null;
        if (signal.aborted) { localAbortController.abort(); } 
        else { externalAbortListener = () => { localAbortController.abort(); }; signal.addEventListener('abort', externalAbortListener, { once: true }); }
        const safeDuration = Math.max(0.5, duration); // Minimum 0.5s to avoid immediate timeout
        durationTimerId = setTimeout(() => { localAbortController.abort(); }, safeDuration * 1000);
        try {
            const response = await fetch(`${url}?worker=${id}&ts=${Date.now()}`, { cache: 'no-store', signal: localAbortController.signal });
            if (localAbortController.signal.aborted) throw { name: 'AbortError', message: `W${id}D fetch aborted` };
            if (!response.ok) throw new Error(`W${id}D HTTP ${response.status}`);
            if (!response.body) throw new Error(`W${id}D no body`);
            reader = response.body.getReader();
            while (true) {
                if (localAbortController.signal.aborted) break; 
                let readResult;
                try { readResult = await reader.read(); } 
                catch (err) { if (localAbortController.signal.aborted || err.name === 'AbortError') break; else throw err; }
                if (readResult.done) break;
                if (readResult.value) { bytesDownloaded += readResult.value.byteLength; if (onChunkComplete) onChunkComplete(readResult.value.byteLength); }
            }
        } catch (error) { if (error.name !== 'AbortError') console.error(`W${id}D CATCH:`, error.message, error.name); } 
        finally {
            clearTimeout(durationTimerId);
            if (externalAbortListener && signal) signal.removeEventListener('abort', externalAbortListener);
            if (reader) { try { if (!reader.closed) await reader.cancel('WorkerDownload_Finally'); if(reader.releaseLock) reader.releaseLock(); } catch (e) { /* ignore */ } }
        }
        return bytesDownloaded;
    }
    async function measureDownloadWithSettings(config, signal, overallProgressCb, totalBytesCb) { /* ... (same as before) ... */ 
        const startTime = performance.now(); let totalBytesDownloadedThisTest = 0; const workers = [];
        const numConnections = Math.max(1, Math.min(config.maxConnections || 1, 8)); // Ensure maxConnections is defined
        for (let i = 0; i < numConnections; i++) {
            workers.push(workerDownload(i, config.downloadEndpoint, config.maxDuration, signal, (chunkBytes) => {
                totalBytesDownloadedThisTest += chunkBytes; if (totalBytesCb) totalBytesCb(totalBytesDownloadedThisTest);
                const elapsedSecondsNow = (performance.now() - startTime) / 1000;
                if (elapsedSecondsNow > 0 && overallProgressCb) overallProgressCb(totalBytesDownloadedThisTest * 8 / elapsedSecondsNow / 1e6);
            }));
        }
        await Promise.allSettled(workers);
        const finalElapsedSeconds = (performance.now() - startTime) / 1000;
        if (signal.aborted) throw { name: 'AbortError', message: 'Download measurement aborted' };
        if (finalElapsedSeconds < 0.1 || totalBytesDownloadedThisTest === 0) return 0;
        return totalBytesDownloadedThisTest * 8 / finalElapsedSeconds / 1e6;
    }
    async function workerUpload(id, url, duration, chunkSize, signal, onChunkComplete) { /* ... (same robust version from previous response) ... */ 
        let bytesUploaded = 0; const startTime = performance.now(); const chunk = new Uint8Array(chunkSize);
        const localAbortController = new AbortController(); let durationTimerId = null; let externalAbortListener = null;
        if (signal.aborted) { localAbortController.abort(); }
        else { externalAbortListener = () => { localAbortController.abort(); }; signal.addEventListener('abort', externalAbortListener, { once: true }); }
        const safeDuration = Math.max(0.5, duration);
        durationTimerId = setTimeout(() => { localAbortController.abort(); }, safeDuration * 1000);
        try {
            while(true) {
                if (localAbortController.signal.aborted) break;
                try { await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: chunk, cache: 'no-store', signal: localAbortController.signal }); }
                catch(err) { if (localAbortController.signal.aborted || err.name === 'AbortError') break; else throw err; }
                bytesUploaded += chunkSize; if (onChunkComplete) onChunkComplete(chunkSize);
                if (localAbortController.signal.aborted) break;
                await new Promise(resolve => setTimeout(resolve, 20)); // Increased delay slightly
            }
        } catch (error) { if (error.name !== 'AbortError') console.error(`W${id}U CATCH:`, error.message, error.name); }
        finally {
            clearTimeout(durationTimerId);
            if (externalAbortListener && signal) signal.removeEventListener('abort', externalAbortListener);
        }
        return bytesUploaded;
    }
    async function measureUploadWithSettings(config, signal, totalBytesCb) { /* ... (same as before) ... */ 
        const startTime = performance.now(); let totalBytesUploadedThisTest = 0; const workers = [];
        const numConnections = Math.max(1, Math.min(config.maxConnections || 1, 8)); // Ensure maxConnections is defined
        for (let i = 0; i < numConnections; i++) {
             workers.push(workerUpload(i, config.uploadEndpoint, config.maxDuration, config.uploadChunkSize, signal, (chunkBytes) => {
                totalBytesUploadedThisTest += chunkBytes; if (totalBytesCb) totalBytesCb(totalBytesUploadedThisTest);
            }));
        }
        await Promise.allSettled(workers);
        const finalElapsedSeconds = (performance.now() - startTime) / 1000;
        if (signal.aborted) throw { name: 'AbortError', message: 'Upload measurement aborted' };
        if (finalElapsedSeconds < 0.1 || totalBytesUploadedThisTest === 0) return 0;
        return totalBytesUploadedThisTest * 8 / finalElapsedSeconds / 1e6;
    }

    // --- Test Runner ---
    async function runMainDownloadAndUnloadedLatencyTest() { /* ... (same logic as before) ... */ 
        if (currentTestController && !currentTestController.signal.aborted) { currentTestController.abort(); await new Promise(resolve => setTimeout(resolve, 150));}
        const controller = new AbortController(); currentTestController = controller;
        const currentRunConfig = { ...testConfig }; mainDownloadTestCompleted = false; advancedTestsRunning = false;
        hideError(); setProgressState('in-progress'); updateSpeedDisplay(0); updateLatencyDisplay('unloaded', '...');
        updateLatencyDisplay('loaded', '...'); updateUploadDisplay('...'); updateMbCounters('download', 0); updateMbCounters('upload', 0);
        if (currentRunConfig.alwaysShowMetrics && !detailsAreVisible) showExtraDetails(true);
        try {
            updateLatencyDisplay('unloaded', '...');
            const unloadedLatency = await measureLatency(currentRunConfig.latencyEndpoint, currentRunConfig.latencyRuns, controller.signal);
            if (controller.signal.aborted) throw { name: 'AbortError', message: 'Main: Latency aborted' }; updateLatencyDisplay('unloaded', unloadedLatency);
            updateSpeedDisplay(0);
            const dlMbps = await measureDownloadWithSettings(currentRunConfig, controller.signal, (cs) => updateSpeedDisplay(cs), (b) => updateMbCounters('download', b));
            if (controller.signal.aborted) throw { name: 'AbortError', message: 'Main: Download aborted' }; updateSpeedDisplay(dlMbps);
            setProgressState('succeeded'); mainDownloadTestCompleted = true;
            if (detailsAreVisible && !advancedTestsRunning) { runAdvancedTests(currentRunConfig, controller); }
        } catch (err) { handleTestError(err, "Main test");
        } finally { if (currentTestController === controller && !advancedTestsRunning) { currentTestController = null; } }
    }
    async function runAdvancedTests(configToUse, controllerForAdvanced) { /* ... (same logic as before) ... */ 
        if (advancedTestsRunning) return; advancedTestsRunning = true;
        const controller = controllerForAdvanced || new AbortController(); // Use passed or new
        if (!controllerForAdvanced && currentTestController && !currentTestController.signal.aborted) { currentTestController.abort(); await new Promise(resolve => setTimeout(resolve, 150)); }
        if (!controllerForAdvanced) currentTestController = controller; // This becomes the main controller if advanced runs standalone
        const currentRunConfig = configToUse || { ...testConfig };
        updateLatencyDisplay('loaded', '...'); updateUploadDisplay('...');
        try {
            let loadedLatencyVal = parseFloat(latencyValueElem?.textContent) || 0;
            if (currentRunConfig.measureLoadedLatencyDuringUpload || true) {
                 loadedLatencyVal = await measureLatency(currentRunConfig.latencyEndpoint, currentRunConfig.latencyRuns, controller.signal);
                 if (controller.signal.aborted) throw { name: 'AbortError', message: 'Advanced: Loaded Latency aborted' }; updateLatencyDisplay('loaded', loadedLatencyVal);
            }
            const ulMbps = await measureUploadWithSettings(currentRunConfig, controller.signal, (b) => updateMbCounters('upload', b));
            if (controller.signal.aborted) throw { name: 'AbortError', message: 'Advanced: Upload aborted' }; updateUploadDisplay(ulMbps);
        } catch (err) { handleTestError(err, "Advanced tests");
        } finally { advancedTestsRunning = false; if (currentTestController === controller) { currentTestController = null; } }
    }
    function handleTestError(err, testSuiteName) { /* ... (same logic as before) ... */ 
        if (err.name === 'AbortError') { if (testSuiteName.toLowerCase().includes("main")) { setProgressState('stopped'); } }
        else {
            console.error(`[CUSTOM_JS] ${testSuiteName} Error:`, err);
            showError(err.message || `The ${testSuiteName.toLowerCase()} test failed.`); setProgressState('failed');
            if (testSuiteName.toLowerCase().includes("main")) { updateSpeedDisplay(0); updateUploadDisplay('---'); updateLatencyDisplay('unloaded', '---'); updateLatencyDisplay('loaded', '---'); }
            else { updateUploadDisplay('---'); updateLatencyDisplay('loaded', '---'); }
        }
    }

    // --- Event Listeners & Initialization ---
    function initializeApp() {
        if (persistConfigInput) {
             persistConfigInput.checked = localStorage.getItem('fc_persisted') === 'true';
        }
        loadSettings(); 
        
        fetchLanguageData().then(() => {
            applyLocalization(); 
            // updateClientInfoDisplay(); // Done in applyLocalization now indirectly

            if (progressIndicator) progressIndicator.addEventListener('click', runMainDownloadAndUnloadedLatencyTest);
            
            if (showMoreDetailsLink) {
                showMoreDetailsLink.style.display = 'block'; 
                showExtraDetails(testConfig.alwaysShowMetrics);

                showMoreDetailsLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    const toBeVisible = !detailsAreVisible;
                    showExtraDetails(toBeVisible);
                    if (toBeVisible && mainDownloadTestCompleted && !advancedTestsRunning) {
                        runAdvancedTests(null, currentTestController);
                    } else if (toBeVisible && !mainDownloadTestCompleted && (!currentTestController || currentTestController.signal.aborted) ) {
                        runMainDownloadAndUnloadedLatencyTest();
                    }
                });
            }

            if (languageSelectorBtn && languageSelectorDropdown) { /* ... (same language selector logic) ... */ 
                const languageOptions = languageSelectorDropdown.querySelectorAll('a.language-option');
                languageOptions.forEach(option => {
                    option.addEventListener('click', (e) => {
                        e.preventDefault(); const langCode = option.getAttribute('hreflang'); setLanguage(langCode);
                        removeClass(languageSelectorDropdown, 'show');
                        const currentIcon = languageSelectorBtn.querySelector('.oc-icon');
                        if (currentIcon) { removeClass(currentIcon, 'oc-icon-keyboard_arrow_up'); addClass(currentIcon, 'oc-icon-keyboard_arrow_down');}
                    });
                });
                languageSelectorBtn.addEventListener('click', (e) => {
                    e.preventDefault(); toggleClass(languageSelectorDropdown, 'show');
                    const currentIcon = languageSelectorBtn.querySelector('.oc-icon');
                    if (currentIcon) { toggleClass(currentIcon, 'oc-icon-keyboard_arrow_up'); toggleClass(currentIcon, 'oc-icon-keyboard_arrow_down'); }
                });
                document.addEventListener('click', function(event) { 
                    if (languageSelectorBtn && languageSelectorDropdown && !languageSelectorBtn.contains(event.target) && !languageSelectorDropdown.contains(event.target)) {
                        if (languageSelectorDropdown.classList.contains('show')) {
                            removeClass(languageSelectorDropdown, 'show');
                            const currentIcon = languageSelectorBtn.querySelector('.oc-icon');
                            if (currentIcon) { removeClass(currentIcon, 'oc-icon-keyboard_arrow_up'); addClass(currentIcon, 'oc-icon-keyboard_arrow_down'); }
                        }
                    }
                });
            }

            if (settingsLink) settingsLink.addEventListener('click', (e) => { e.preventDefault(); toggleSettingsPanel(true); });
            if (applyConfigBtn) applyConfigBtn.addEventListener('click', (e) => { e.preventDefault(); saveSettings(); runMainDownloadAndUnloadedLatencyTest(); });
            if (resetConfigBtn) resetConfigBtn.addEventListener('click', (e) => { e.preventDefault(); resetSettingsToDefault(); applyLocalization(); /* Re-apply after reset */ });
            if (cancelConfigBtn) cancelConfigBtn.addEventListener('click', (e) => { e.preventDefault(); loadSettings(); /* Re-load to revert changes */ toggleSettingsPanel(false); });
            
            setProgressState('stopped'); addClass(progressIcon, 'oc-icon-refresh');
            updateSpeedDisplay(0); updateLatencyDisplay('unloaded', 0); updateLatencyDisplay('loaded', 0); updateUploadDisplay(0);
            updateMbCounters('download', 0); updateMbCounters('upload', 0);
            showExtraDetails(testConfig.alwaysShowMetrics);

            setTimeout(runMainDownloadAndUnloadedLatencyTest, 300);
        }).catch(err => {
            console.error("Error during app initialization (languages):", err);
            localizedStrings = createFallbackEnglishStrings(); applyLocalization(); 
            // Initialize essential buttons even if languages fail
             if (progressIndicator) progressIndicator.addEventListener('click', runMainDownloadAndUnloadedLatencyTest);
             // Add other essential listeners if needed
            setTimeout(runMainDownloadAndUnloadedLatencyTest, 300); // Still try to auto-start
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeApp);
    } else {
        initializeApp();
    }
})();