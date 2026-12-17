use framework "Foundation"
use scripting additions

on toJSON(nsObj)
    set jsonData to current application's NSJSONSerialization's dataWithJSONObject:nsObj options:0 |error|:(missing value)
    return (current application's NSString's alloc()'s initWithData:jsonData encoding:(current application's NSUTF8StringEncoding)) as text
end toJSON

on okResp(dataObj)
    set r to current application's NSMutableDictionary's new()
    r's setValue:true forKey:"ok"
    r's setValue:dataObj forKey:"data"
    return my toJSON(r)
end okResp

on errResp(msg)
    set r to current application's NSMutableDictionary's new()
    r's setValue:false forKey:"ok"
    r's setValue:msg forKey:"error"
    return my toJSON(r)
end errResp

on run argv
    -- argv[1]: library path, argv[2]: record GUID, argv[3]: max characters, argv[4]: offset
    set libPath to item 1 of argv
    set recGUID to item 2 of argv
    set maxChars to (item 3 of argv) as integer
    set startAt to (item 4 of argv) as integer

    -- Collect file aliases inside tell (POSIX path coercion fails inside tell application block)
    set libFiles to {}
    tell application "EagleFiler"
        set libCount to count of library documents
        repeat with i from 1 to libCount
            set end of libFiles to (file of library document i)
        end repeat
    end tell
    -- Find matching library by comparing POSIX paths outside tell block
    set theLib to missing value
    repeat with i from 1 to count of libFiles
        set libPathRaw to POSIX path of (item i of libFiles)
        set normalPath to ((current application's NSString's stringWithString:libPathRaw)'s stringByStandardizingPath()) as text
        if normalPath is libPath then
            tell application "EagleFiler"
                set theLib to library document i
            end tell
            exit repeat
        end if
    end repeat
    if theLib is missing value then return my errResp("library not open: " & libPath)

    set theRec to missing value
    tell application "EagleFiler"
        try
            set theRec to first library record of theLib whose guid is recGUID
        on error
            return my errResp("record not found: " & recGUID)
        end try
    end tell

    -- EagleFiler extracts the text itself (PDF, RTF, HTML, web archive, e-mail).
    -- It gives up after TextToolScriptTimeout (10 s by default).
    set isFolder to false
    set fullText to ""
    tell application "EagleFiler"
        try
            set isFolder to is folder of theRec
            if not isFolder then
                with timeout of 60 seconds
                    set fullText to (text content of theRec) as text
                end timeout
            end if
        on error errMsg
            return my errResp("failed to read the record's text (EagleFiler stops after its TextToolScriptTimeout, 10 s by default): " & errMsg)
        end try
    end tell
    if isFolder then return my errResp("record is a folder: " & recGUID)

    set ns to current application's NSString's stringWithString:fullText
    set totalLength to ns's |length|() as integer
    if startAt > totalLength then set startAt to totalLength
    set endAt to startAt + maxChars
    if endAt > totalLength then set endAt to totalLength
    -- Widen the range to whole characters, so a cut never splits an emoji or a surrogate pair
    set wanted to current application's NSMakeRange(startAt, endAt - startAt)
    set r to ns's rangeOfComposedCharacterSequencesForRange:wanted
    set sliceStart to location of r
    set sliceEnd to sliceStart + (|length| of r)
    set slice to ns's substringWithRange:r

    set d to current application's NSMutableDictionary's new()
    d's setValue:recGUID forKey:"guid"
    d's setValue:slice forKey:"text"
    d's setValue:sliceStart forKey:"offset"
    d's setValue:totalLength forKey:"total_length"
    d's setValue:(sliceEnd < totalLength) forKey:"truncated"
    return my okResp(d)
end run
