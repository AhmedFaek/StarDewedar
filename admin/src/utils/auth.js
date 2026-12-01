/**
 * Decode JWT token from localStorage
 * @returns {object} Decoded token data or null
 */
export const getDecodedToken = () => {
    const token = localStorage.getItem('accessToken')

    if (!token) return null

    try {
        // JWT format: header.payload.signature
        const parts = token.split('.')
        if (parts.length !== 3) return null

        // Decode the base64url payload (second part) safely including UTF-8 characters
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
        const binary = atob(padded)
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
        const decoded = JSON.parse(new TextDecoder().decode(bytes))
        return decoded
    } catch (error) {
        console.error('Failed to decode token:', error)
        return null
    }
}

/**
 * Get current logged-in user info
 * @returns {object} User data with userId, role, name
 */
export const getCurrentUser = () => {
    return getDecodedToken()
}
