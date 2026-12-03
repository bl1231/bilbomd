import { screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Footer from './index'
import { version } from '../../../../package.json'
import { renderWithProviders } from 'test/test-utils'

describe('Footer Component', () => {
  it('renders footer content correctly', () => {
    renderWithProviders(<Footer />)

    expect(
      screen.getByText('"dynamicity... the essence of BilboMD"')
    ).toBeInTheDocument()
    expect(screen.getByText(/Copyright ©/)).toBeInTheDocument()
    expect(screen.getByText('2025', { exact: false })).toBeInTheDocument()

    const link = screen.getByText('SIBYLS Beamline')
    expect(link).toHaveAttribute('href', 'https://bl1231.als.lbl.gov')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    // Version only: the git hash is no longer shown
    expect(
      screen.getByText(new RegExp(`BilboMD v${version.replace(/\./g, '\\.')}$`))
    ).toBeInTheDocument()

    // The GitHub link must not use break-all, which shattered the word
    // letter-by-letter when the footer was squeezed on narrow screens
    const githubLink = screen.getByText('GitHub').closest('p')
    expect(githubLink).not.toHaveStyle({ wordBreak: 'break-all' })
  })
})
