CLIPFORGE YOUTUBE PREVIEW UPDATE

This update changes only the Netlify frontend index.html.
- YouTube watch, youtu.be, Shorts, embed and live links use the official privacy-enhanced YouTube player for preview.
- YouTube links are no longer sent to the Render yt-dlp downloader from the Load button.
- To edit/export, upload an original video file that you own or are authorized to use.
- Other supported platforms continue to use the existing backend flow.

DEPLOY
1. Keep a backup of your current Netlify site files.
2. Replace the Netlify site's index.html with the index.html in this ZIP (or upload the complete ZIP contents to the existing site using your current deployment method).
3. Publish/redeploy Netlify. Do not replace the Render server files with this frontend ZIP.
4. Test a public YouTube video that allows embedding.

Note: YouTube's official embed player previews the video; it does not provide the underlying downloadable video file to the editor. Editing requires an authorized local video file. Some videos disable embedding or have regional/age restrictions.
