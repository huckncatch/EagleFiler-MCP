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

on findLibIndex(libPath)
    -- Collect file aliases inside tell (POSIX path coercion fails inside tell application block)
    set libFiles to {}
    tell application "EagleFiler"
        repeat with i from 1 to count of library documents
            set end of libFiles to (file of library document i)
        end repeat
    end tell
    repeat with i from 1 to count of libFiles
        set libPathRaw to POSIX path of (item i of libFiles)
        set normalPath to ((current application's NSString's stringWithString:libPathRaw)'s stringByStandardizingPath()) as text
        if normalPath is libPath then return i
    end repeat
    return missing value
end findLibIndex

on run argv
    -- argv[1]: library path
    -- Returns every record that has a note and is not in the trash. The
    -- caller matches the Quicken tokens, so no search field is used and
    -- EagleFiler stays in the background.
    set libPath to item 1 of argv

    set libIndex to my findLibIndex(libPath)
    if libIndex is missing value then
        tell application "EagleFiler"
            open POSIX file libPath
        end tell
        repeat 10 times
            delay 0.3
            set libIndex to my findLibIndex(libPath)
            if libIndex is not missing value then exit repeat
        end repeat
    end if
    if libIndex is missing value then return my errResp("library not open: " & libPath)

    set resultList to current application's NSMutableArray's new()
    try
        tell application "EagleFiler"
            set theLib to library document libIndex
            set recs to (every library record of theLib whose has note is true and trashed is false)
            repeat with rec in recs
                set d to current application's NSMutableDictionary's new()
                d's setValue:(guid of rec) forKey:"guid"
                d's setValue:(title of rec) forKey:"title"
                d's setValue:(note text of rec) forKey:"note_text"
                resultList's addObject:d
            end repeat
        end tell
    on error errMsg
        return my errResp("Failed to read notes: " & errMsg)
    end try

    set resultData to current application's NSMutableDictionary's new()
    resultData's setValue:resultList forKey:"records"
    return my okResp(resultData)
end run
