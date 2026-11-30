/*
RW Reader Chrome Extension
Copyright (c) 2025 Karen Grigorian
Licensed under the MIT License (code)

This extension uses document types defined by the Reader's Web project.
All Reader's Web document types (current and future) are licensed under CC BY-ND 4.0.

For the official list of document types and specifications, see:
https://github.com/kgcoder/readers-web-specs
*/


let parsingConfig = ''
let currentLocation
let hasFlinks = false


let hasEmbeddedHDOC = false

let fetchMode = 'strict'


let isShowingReader = false
let isShowingParsingRulesConstructor = false
let isUnforcedEmbeddedDoc = false // embedded HDOC, CDOC or CONDOC without the 'forced' flag

const RELOAD_SUPPRESS_WINDOW_MS = 2000

// Embedded CDOC/CONDOC data scripts, in detection order. The "-source" ids are the legacy format
// (whole source in a "source" string), supported temporarily alongside the structured "-data" format.
const EMBEDDED_CDOC_CONDOC_SCRIPTS = [
    { scriptId: 'cdoc-data',     isCondoc: false, isLegacy: false },
    { scriptId: 'cdoc-source',   isCondoc: false, isLegacy: true },
    { scriptId: 'condoc-data',   isCondoc: true,  isLegacy: false },
    { scriptId: 'condoc-source', isCondoc: true,  isLegacy: true },
]
    
    
document.addEventListener('DOMContentLoaded', onLoad);


document.onkeydown = onKeyPress
//chrome.storage.local.clear()

async function onKeyPress(e) {
      if(e.key === ']' && e.ctrlKey){
        if(isShowingReader)return

        const showAlert = () => {
            alert('There are no saved parsing rules for this website')
        }


        const contentEl  = document.querySelector('.hdoc-content')
        const dataScript = document.getElementById("hdoc-data");
        const hasEmbeddedHdoc = !!(contentEl && dataScript)
        const hasEmbeddedCdocOrCondoc = EMBEDDED_CDOC_CONDOC_SCRIPTS.some(({ scriptId }) => !!document.getElementById(scriptId))

        if (hasEmbeddedHdoc || hasEmbeddedCdocOrCondoc) {
            await chrome.storage.local.set({showUnforcedEmbeddedDocAnyway:true})
            window.location.reload()
            return
        }
    
        const result = await chrome.storage.local.get('parsingRulesObject')
        if(!result || !result.parsingRulesObject){
            showAlert()
            return
        }

        const rules = await getSavedParsingRulesForLocation(currentLocation)


        if(rules){
            await chrome.storage.local.set({useSavedParsingRules:true})
            window.location.reload()
        }else{
            showAlert()
        }
        

       
    }
    
}


// One-shot flag set by Ctrl+] right before reloading: show an unforced embedded doc in the reader this time.
async function consumeShowUnforcedAnyway() {
    const result = await chrome.storage.local.get('showUnforcedEmbeddedDocAnyway')
    if (!result.showUnforcedEmbeddedDocAnyway) return false
    await chrome.storage.local.set({ showUnforcedEmbeddedDocAnyway: false })
    return true
}


async function getSavedParsingRulesForLocation(locationString){
    const match = locationString.match(/^https?:\/\/([^/]+)\/?.*?$/)
    if(match){
        const domain = match[1]
        const result = await chrome.storage.local.get('parsingRulesObject')
        if(!result || !result.parsingRulesObject)return null
        const rulesString = result.parsingRulesObject[domain]
        return rulesString
    }
    return null
}

async function onLoad() {
    
    currentLocation = window.location.toString()

    if (currentLocation.includes('#')) {
        currentLocation = currentLocation.split('#')[0]
    }



    const result = await chrome.storage.local.get('justReloadedAt')
    const justReloadedAt = result.justReloadedAt || 0
    const closedRecently = (Date.now() - justReloadedAt) < RELOAD_SUPPRESS_WINDOW_MS

    if (!closedRecently) {
        showReaderOverlay()
    }

}



chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {

    if(message === 'giveMePageMetadata'){
        
        sendPageMetadata()

    }else{
        const messageName = message.messageName

        if(messageName === 'DownloadConnectedPage'){
            const url = message.url
            window.postMessage({ type: "DOWNLOAD_USER_SPECIFIED_PAGE", url },"*");
        }

        if (messageName === 'ToggleThinLinks') {
            const useThinLinks = message.enabled
            saveFlinksThickness(useThinLinks)
            window.postMessage({ type: "FLINK_THICKNESS_UPDATED", useThinLinks },"*");
        }

        if (messageName === 'SetFetchMode') {
            const mode = message.fetchMode
            saveFetchMode(mode)
            fetchMode = mode
            window.postMessage({ type: "UPDATE_FETCH_MODE_CONFIG", mode }, "*")
        }

        if (messageName === 'SetTheme') {
            const themeName = message.theme
            saveTheme(themeName)
            window.postMessage({ type: "THEME_CHANGED", theme: themeName }, "*")
        }

        if (messageName === 'SetFontSet') {
            const fontSet = message.fontSet
            saveFontSet(fontSet)
            window.postMessage({ type: "FONT_SET_CHANGED", fontSet }, "*")
        }

        if (messageName === 'SetFavorites') {
            const favorites = message.favorites
            saveFavorites(favorites)
            window.postMessage({ type: "FAVORITES_CHANGED", favorites }, "*")
        }

        if (messageName === 'OpenInParsingRulesConstructor') {


            showParsingRulesConstructor()

        }

    
        

    }
    

    return true

})



async function sendPageMetadata() {

    const areLinksThin = await getLinkThicknessFromStorage()
    const storedFetchMode = await getFetchModeFromStorage()
    const storedTheme = await getThemeFromStorage()
    const storedFontSet = await getFontSetFromStorage()
    const storedFavorites = await getFavoritesFromStorage()

    chrome.runtime.sendMessage({
        type: 'pageMetadata',
        payload: {
            areLinksThin,
            fetchMode: storedFetchMode,
            theme: storedTheme,
            fontSet: storedFontSet,
            favorites: storedFavorites,
            isShowingReader,
            isShowingParsingRulesConstructor,
            currentLocation,
            isUnforcedEmbeddedDoc
        }
    })

}






async function getLinkThicknessFromStorage() {
    const result = await chrome.storage.local.get('thinLinks')
    const isThin = result.thinLinks ?? false
    return isThin
}

async function saveFlinksThickness(isThin) {
    chrome.storage.local.set({ thinLinks:isThin })
}


async function getFetchModeFromStorage() {
    const result = await chrome.storage.local.get('fetchMode')
    return result.fetchMode ?? 'strict'
}

async function saveFetchMode(mode) {
    chrome.storage.local.set({ fetchMode: mode })
}

async function getThemeFromStorage() {
    const result = await chrome.storage.local.get('theme')
    return result.theme ?? 'light'
}

async function saveTheme(themeName) {
    chrome.storage.local.set({ theme: themeName })
}

async function getFontSetFromStorage() {
    const result = await chrome.storage.local.get('fontSet')
    return result.fontSet
}

async function saveFontSet(index) {
    chrome.storage.local.set({ fontSet: index })
}

async function getFavoritesFromStorage() {
    const result = await chrome.storage.local.get('favorites')
    return result.favorites ?? []
}

async function saveFavorites(favorites) {
    chrome.storage.local.set({ favorites })
}


// Builds the fetch allowlist (documentHostnames, owned by bridge.js) from the MAIN document:
// its connections, its comments URL and, for a CONDOC, its <main> page.
// Pages fetched later only extend it with their comments URL (see registerDocumentHostnames in bridge.js).
function addDocumentHostnames(contentString, hdocDataJSON, isCondoc) {
    function tryAdd(urlStr) {
        if (!urlStr) return
        try { documentHostnames.add(new URL(urlStr.trim()).hostname) } catch {}
    }
    if (hdocDataJSON) {
        for (const con of (hdocDataJSON.connections ?? [])) tryAdd(con.url)
        tryAdd(hdocDataJSON?.panels?.comments?.url)
        if (isCondoc && typeof hdocDataJSON.main === 'string') tryAdd(hdocDataJSON.main)
        return
    }
    for (const m of contentString.matchAll(/<doc\s[^>]*url=(["'])(.*?)\1/gi)) tryAdd(m[2])
    const cm = contentString.match(/<comments[^>]*>([^<]+)<\/comments>/i)
    if (cm) tryAdd(cm[1])
    if (isCondoc) {
        const mm = contentString.match(/<main[^>]*>([^<]+)<\/main>/i)
        if (mm) tryAdd(mm[1])
    }
}





async function showReaderOverlay() {

    let isEmbeddedCdoc = false
    let isEmbeddedCondoc = false

    // Hostnames are registered only once we know the page will be shown in the reader.
    const hostnameRegistrations = []

    const useThinLinks = await getLinkThicknessFromStorage()
    fetchMode = await getFetchModeFromStorage()



    let theTitle
    let contentEl = document.querySelector('.hdoc-content')

    let hdocDataJSON
  
    if (contentEl) {

        const dataScript = document.getElementById("hdoc-data");

        if (dataScript) {
            try {
                const rawJSON = dataScript.textContent.trim()

                hdocDataJSON = JSON.parse(rawJSON)

                isUnforcedEmbeddedDoc = !hdocDataJSON.forced

                if (isUnforcedEmbeddedDoc && !(await consumeShowUnforcedAnyway())) return

                const header = hdocDataJSON.header
                if (header) {
                    const title = header.h1
                    if (title && title.trim()) {
                        theTitle = title
                    }
                }

                hostnameRegistrations.push([null, hdocDataJSON, false])

            } catch (e) {
                console.log(e)
            }
        }
    }

    let contentString
    let savedParsingRules
    let isOnePre = false
    if (!theTitle || !contentEl) {

        contentString = document.body.innerHTML

        const pres = document.querySelectorAll('pre')
        if(pres && pres.length === 1){

            const pre = pres[0]
      
            contentString = unescapeHTML(pre.innerHTML) 
                isOnePre = true
            }
        contentString = fixSelfClosingTags(contentString)
                
        const collageMatch = contentString.match(/<cdoc\b[^>]*>([\s\S]*?)<\/cdoc>/im)
        const textViewMatch = contentString.match(/<hdoc\b[^>]*>([\s\S]*?)<\/hdoc>/im)
        const condocMatch = contentString.match(/<condoc\b[^>]*>([\s\S]*?)<\/condoc>/im)

        if (textViewMatch) hostnameRegistrations.push([textViewMatch[0], null, false])
        if (collageMatch)  hostnameRegistrations.push([collageMatch[0],  null, false])
        if (condocMatch)   hostnameRegistrations.push([condocMatch[0],   null, true])

        for (const { scriptId, isCondoc, isLegacy } of EMBEDDED_CDOC_CONDOC_SCRIPTS) {
            let embeddedData
            try {
                embeddedData = JSON.parse(document.getElementById(scriptId).textContent)
            } catch {
                continue
            }
            if (!embeddedData) continue
            const requiredField = isLegacy ? 'source' : (isCondoc ? 'main' : 'svg')
            const requiredValue = embeddedData[requiredField]
            if (typeof requiredValue !== 'string' || !requiredValue.trim()) continue

            if (!embeddedData.forced) {
                isUnforcedEmbeddedDoc = true
                if (!(await consumeShowUnforcedAnyway())) return
            }

            if (isCondoc) isEmbeddedCondoc = true
            else isEmbeddedCdoc = true
            if (isLegacy) hostnameRegistrations.push([embeddedData.source, null, isCondoc])
            else hostnameRegistrations.push([null, embeddedData, isCondoc])
            // The title is kept because the structured format takes the document title from the page's <title>.
            const escapedTitle = document.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            // The data script may also sit in <head>, which isn't copied, so it's added to the body then.
            const dataScript = document.getElementById(scriptId)
            const dataScriptOutsideBody = document.body.contains(dataScript) ? '' : dataScript.outerHTML
            contentString = '<html><head><title>' + escapedTitle + '</title></head><body>' + document.body.innerHTML + dataScriptOutsideBody + '</body></html>'
            contentString = fixSelfClosingTags(contentString)
            break
        }
    

        if (!textViewMatch && !collageMatch && !condocMatch && !isEmbeddedCdoc && !isEmbeddedCondoc) {
            const result = await chrome.storage.local.get('useSavedParsingRules')
            if(result.useSavedParsingRules){
                await chrome.storage.local.set({useSavedParsingRules:false})

                savedParsingRules = await getSavedParsingRulesForLocation(currentLocation)

                if(!isOnePre) {
                    contentString = document.documentElement.outerHTML
                    contentString = fixSelfClosingTags(contentString)

                }

            }

            if(!savedParsingRules) return
        }
        


    }
        
    if(!contentString){
        contentString = document.documentElement.outerHTML
        contentString = fixSelfClosingTags(contentString)

    }



    if(savedParsingRules && savedParsingRules !== 'text'){
        const selectors = getSelectorsFromConfigString(savedParsingRules)

        const showParsingError = () => {
            alert('Something is wrong with the parsing rules for this site')
        }
        
        if(!selectors || !selectors.contentSelector){
            showParsingError()
            return
        }
        const {contentSelector} = selectors
        if(!contentSelector){
            showParsingError()
            return
        }

        const contentEl = document.querySelector(contentSelector)
        if(!contentEl){
            showParsingError()
            return
        }

        

    }

    for (const args of hostnameRegistrations) addDocumentHostnames(...args)

    const res = await fetch(chrome.runtime.getURL("adapter/reader.html"));
    const html = await res.text();
    


    document.documentElement.innerHTML = `
  <head><title>${document.title}</title></head>
  <body><div id="my-reader">Loading...</div></body>
`;
    for (const script of document.scripts) {
        script.remove();
    }

    document.write = () => {};
    


    document.body.innerHTML = html;

    document.body.removeAttribute("class");

    isShowingReader = true

    const script = document.createElement('script');
    script.type = "module";
    script.src = chrome.runtime.getURL('adapter/startup.js');
    script.onload = () => {
        window.dispatchEvent(new CustomEvent('initReader', {detail:{ contentString, url:currentLocation, useThinLinks, savedParsingRules }}));
    };
    pendingPortSend = true
    document.body.appendChild(script);




    const viewportMeta = document.createElement('meta')
    viewportMeta.name = 'viewport'
    viewportMeta.content = 'width=device-width, initial-scale=1.0'
    document.head.appendChild(viewportMeta)

    const adapterCssLink = document.createElement('link')
    adapterCssLink.href = chrome.runtime.getURL('adapter/reader.css')
    adapterCssLink.rel = "stylesheet"
    document.head.appendChild(adapterCssLink)

    const cssLink = document.createElement('link')
    cssLink.href = chrome.runtime.getURL('reader/reader.css')
    cssLink.rel = "stylesheet"
    document.head.appendChild(cssLink)

    const pageInfoCSSLink = document.createElement('link')
    pageInfoCSSLink.href = chrome.runtime.getURL('reader/PageInfo.css')
    pageInfoCSSLink.rel = "stylesheet"
    document.head.appendChild(pageInfoCSSLink)

    const exportPageCSSLink = document.createElement('link')
    exportPageCSSLink.href = chrome.runtime.getURL('reader/ExportPage.css')
    exportPageCSSLink.rel = "stylesheet"
    document.head.appendChild(exportPageCSSLink)

    const kThemeNames = ['light', 'dark', 'sepia', 'matrix', 'mint', 'navy', 'ocean', 'lavender', 'rose', 'slate', 'olive']
    for (const themeName of kThemeNames) {
        const themeLink = document.createElement('link')
        themeLink.href = chrome.runtime.getURL(`reader/themes/${themeName}.css`)
        themeLink.rel = "stylesheet"
        document.head.appendChild(themeLink)
    }

    const hdocStylesLink = document.createElement('link')
    hdocStylesLink.href = chrome.runtime.getURL('reader/hdocStyles.css')
    hdocStylesLink.rel = "stylesheet"
    document.head.appendChild(hdocStylesLink)
}


async function showParsingRulesConstructor(){

    const contentString = document.documentElement.outerHTML


    const res = await fetch(chrome.runtime.getURL("prconstructor/prconstructor.html"));
    const html = await res.text();
    


    document.documentElement.innerHTML = `
  <head><title>${document.title}</title></head>
  <body><div id="my-reader">Loading...</div></body>
`;
    for (const script of document.scripts) {
    script.remove();
    }
    document.write = () => {};
    
    document.body.innerHTML = html;

    document.body.removeAttribute("class");

    isShowingParsingRulesConstructor = true

    const script = document.createElement('script');
    script.type = "module";
    script.src = chrome.runtime.getURL('prconstructor/prConstructorStartup.js');
    script.onload = () => {
        window.dispatchEvent(new CustomEvent('initParsingRulesConstructor', {detail:{ contentString, url:currentLocation }}));
    };
    document.body.appendChild(script);

    const cssLink = document.createElement('link')
    cssLink.href = chrome.runtime.getURL('prconstructor/prconstructor.css')
    cssLink.rel = "stylesheet"
    document.head.appendChild(cssLink)

    const hdocStylesLink = document.createElement('link')
    hdocStylesLink.href = chrome.runtime.getURL('reader/hdocStyles.css')
    hdocStylesLink.rel = "stylesheet"
    document.head.appendChild(hdocStylesLink)
} 

function unescapeHTML(html) {
    return new DOMParser()
        .parseFromString('<!doctype html><body>' + html, 'text/html')
        .body.textContent;
}

//==========
//methods duplicated in the Reader
function getSelectorsFromConfigString(configString){
    const actions = getActionsFromConfigString(configString)

    if(!actions)return null

    let contentSelector
    let titleSelector

    let removalSelectors = []


    let authorNameSelector
    let publicationDateSelector


    actions.forEach(a => {
        if(a.action === 'c'){
            contentSelector = decodeURIComponent(a.text.trim())
        }
        if (a.action === 'r') {
            const tags = decodeURIComponent(a.text.trim()).split(',').map(tag => tag.trim()).filter(tag => !!tag)
            removalSelectors.push(...tags)
        }
        if (a.action === 't') {
            titleSelector = decodeURIComponent(a.text.trim())
        }

        if (a.action === 'a') {
            authorNameSelector = decodeURIComponent(a.text.trim()) 
        }

        if (a.action === 'd') {
            publicationDateSelector = decodeURIComponent(a.text)
        }

    })

    return {contentSelector,titleSelector,removalSelectors,authorNameSelector,publicationDateSelector}
        

}

function getActionsFromConfigString(configString){
    const actions = []
    const chunks = configString.split('/')
    if (chunks.length % 2 !== 0) {
       
        return false
    }

    while (chunks.length) {
        const actionName = chunks.shift()
        const actionText = chunks.shift()
        actions.push({ action: actionName.toLowerCase(), text: actionText})
    }
    

    const selector = actions.find(item => item.action === 'c')?.text
    
    if (!selector) {
       
        return false
    }


    return actions

}

function fixSelfClosingTags(str) {
    const selfClosingTags = ['mapping', 'search', 'comment']
    for (const tag of selfClosingTags) {
        str = str.replace(new RegExp(`<\\/${tag}>`, 'gi'), '')
        str = str.replace(new RegExp(`<${tag}\\b([^>]*)(?<!/)>`, 'gi'), `<${tag}$1/>`)
    }
    return str
}